(function () {
  const panel = document.getElementById('systemAdminPanel');
  if (!panel || panel.dataset.mounted) return;
  panel.dataset.mounted = 'true';
  const form = document.getElementById('systemAdminForm'), input = document.getElementById('systemAdminEmail');
  const message = document.getElementById('systemAdminMessage'), list = document.getElementById('systemAdminMembers');
  const initialize = document.getElementById('systemAdminInitialize'), refresh = document.getElementById('systemAdminRefresh');
  const history = document.getElementById('systemAdminHistory'), historyEvents = document.getElementById('systemAdminHistoryEvents');
  const historyStatus = document.getElementById('systemAdminHistoryStatus'), historyMore = document.getElementById('systemAdminHistoryMore');
  let activeTab = 'members', lastPeopleTab = 'members', historyLoaded = false;
  let historyCursor = null, inviteOpen = false, loadingAction = '', appendingHistory = false;
  const inviteToggle = document.getElementById('systemAdminInviteToggle');
  const inviteCancel = document.getElementById('systemAdminInviteCancel');
  const inviteModal = document.getElementById('systemAdminInviteModal');
  const confirmModal = document.getElementById('systemAdminConfirmModal');
  let pendingAction = null;
  function closeDialog(dialog) { if (dialog.open) dialog.close(); dialog.hidden = true; }
  function askConfirmation(action, email, invitationId) {
    if (!allowed() || busy) return;
    pendingAction = { action, email, invitationId, uid: user()?.uid };
    const revoke = action === 'revoke';
    document.getElementById('systemAdminConfirmTitle').textContent = revoke ? 'ถอนตำแหน่งแอดมินระบบ?' : 'ยกเลิกคำเชิญแอดมิน?';
    document.getElementById('systemAdminConfirmEmail').textContent = email;
    document.getElementById('systemAdminConfirmDescription').textContent = revoke ? 'บัญชีนี้จะเสียสิทธิ์แอดมินระบบ โดยตำแหน่งสตาฟประจำปียังคงอยู่' : 'บัญชีนี้จะไม่สามารถรับตำแหน่งจากคำเชิญนี้ได้ หากต้องการเพิ่มผู้ดูแลภายหลัง ต้องส่งคำเชิญใหม่';
    document.getElementById('systemAdminConfirmSubmit').textContent = revoke ? 'ยืนยันถอนตำแหน่ง' : 'ยืนยันยกเลิกคำเชิญ';
    document.getElementById('systemAdminConfirmStatus').textContent = '';
    confirmModal.hidden = false; confirmModal.showModal();
    document.getElementById('systemAdminConfirmCancel').focus();
  }
  const historyIds = new Set();
  const membersEmpty = document.getElementById('systemAdminMembersEmpty'), invitationsEmpty = document.getElementById('systemAdminInvitationsEmpty'), historyEmpty = document.getElementById('systemAdminHistoryEmpty');
  function resetHistory() {
    historyLoaded = false; historyEmpty.hidden = true;
    historyCursor = null; historyIds.clear(); historyEvents.replaceChildren(); historyStatus.textContent = ''; historyMore.hidden = true;
  }
  function renderHistory(data, append) {
    if (!append) resetHistory();
    const labels = {initialize:'ตั้งค่าแอดมินเริ่มต้น',grant:'แต่งตั้งแอดมิน (ระบบเดิม)',invite:'เชิญแอดมิน',cancelInvite:'ยกเลิกคำเชิญ',acceptInvite:'ยอมรับตำแหน่ง',revoke:'ถอนตำแหน่งแอดมิน'};
    const format = new Intl.DateTimeFormat('th-TH', {timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'});
    for (const event of data.events) {
      if (historyIds.has(event.id)) continue;
      historyIds.add(event.id);
      const row = document.createElement('li'), date = new Date(event.at);
      const time = event.at && Number.isFinite(date.getTime()) ? format.format(date) : 'ไม่ระบุเวลา';
      const title = document.createElement('strong'), timestamp = document.createElement('span'), detail = document.createElement('span');
      title.textContent = labels[event.action] || 'รายการอื่น';
      timestamp.className = 'system-admin-history-time'; timestamp.textContent = time;
      detail.className = 'system-admin-history-detail';
      detail.textContent = `ผู้ดำเนินการ: ${event.actorEmail || 'ไม่ระบุ'} · บัญชีที่เกี่ยวข้อง: ${event.targetEmail || 'ไม่ระบุ'}`;
      row.append(title, timestamp, detail);
      historyEvents.append(row);
    }
    historyLoaded = true; historyCursor = data.nextCursor || null; historyMore.hidden = !historyCursor;
    historyEmpty.hidden = historyIds.size > 0 || !!historyCursor;
    historyStatus.textContent = historyIds.size ? `แสดง ${historyIds.size} รายการ${historyCursor ? '' : ' · ครบแล้ว'}` : '';
  }
  let generation = 0, busy = false, loadedIdentity = '', initialized = false;
  const user = () => window.sgcuAuth?.auth?.currentUser;
  const allowed = () => window.sgcuSystemAdminAccess?.isAdmin() === true;
  function controls() {
    form.hidden = !allowed() || !initialized || !inviteOpen;
    if (form.hidden) closeDialog(inviteModal);
    else if (!inviteModal.open) { inviteModal.hidden = false; inviteModal.showModal(); }
    inviteToggle.hidden = !allowed() || !initialized;
    inviteToggle.setAttribute('aria-expanded', String(!form.hidden));
    document.getElementById('systemAdminMobileInvite').setAttribute('aria-expanded', String(!form.hidden));
    document.getElementById('systemAdminMobileRefresh').setAttribute('aria-label', activeTab === 'history' ? 'รีเฟรชประวัติ' : 'รีเฟรชรายชื่อ');
    initialize.hidden = !allowed() || initialized || !!loadingAction;
    refresh.hidden = !allowed() || activeTab === 'history';
    history.hidden = !allowed() || activeTab !== 'history' || (!initialized && !loadingAction);
    document.getElementById('systemAdminPeople').hidden = !allowed() || activeTab === 'history' || (!initialized && !loadingAction);
    document.getElementById('systemAdminRoster').hidden = activeTab !== 'members';
    document.getElementById('systemAdminPending').hidden = activeTab !== 'invitations';
    for (const [id, name] of [['systemAdminMembersTab','members'],['systemAdminInvitationsTab','invitations']]) {
      const tab = document.getElementById(id), selected = activeTab === name;
      tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected || (activeTab === 'history' && name === 'members') ? 0 : -1; tab.classList.toggle('is-active', selected);
    }
    document.getElementById('systemAdminMainTabs').hidden = !allowed() || (!initialized && !loadingAction);
    for (const [id, selected] of [['systemAdminManageTab', activeTab !== 'history'], ['systemAdminHistoryTab', activeTab === 'history']]) {
      const tab = document.getElementById(id);
      tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1; tab.classList.toggle('is-active', selected);
    }
    document.getElementById('systemAdminMobileNav').hidden = !allowed() || (!initialized && !loadingAction);
    for (const [id, name] of [['Members','members'],['Invitations','invitations'],['History','history']]) {
      document.getElementById('systemAdminMobile'+id).setAttribute('aria-pressed', String(activeTab === name));
    }
    const listLoading = allowed() && loadingAction === 'list';
    const historyLoading = allowed() && activeTab === 'history' && (listLoading || loadingAction === 'history');
    for (const name of ['Members','Invitations']) {
      document.getElementById('systemAdmin'+name+'Skeleton').hidden = !listLoading;
      document.getElementById('systemAdmin'+name).hidden = listLoading;
    }
    document.getElementById('systemAdminHistorySkeleton').hidden = !historyLoading;
    historyEvents.hidden = historyLoading && !appendingHistory;
    historyMore.hidden = historyLoading || !historyCursor;
    historyStatus.hidden = listLoading;
    for (const id of ['systemAdminMemberCount','systemAdminInvitationCount']) document.getElementById(id).hidden = listLoading;
    if (historyLoading) historyEmpty.hidden = true;
    panel.querySelectorAll('button,input').forEach(el => { el.disabled = busy || !allowed() || el.dataset.lastAdmin === 'true'; });
    panel.setAttribute('aria-busy', String(busy));
  }
  function clear() {
    pendingAction = null; closeDialog(confirmModal); closeDialog(inviteModal);
    resetHistory(); activeTab = lastPeopleTab = 'members'; inviteOpen = false; membersEmpty.hidden = invitationsEmpty.hidden = true;
    generation++; busy = false; loadingAction = ''; appendingHistory = false; loadedIdentity = ''; initialized = false;
    list.replaceChildren(); document.getElementById('systemAdminInvitations').replaceChildren(); input.value = ''; controls();
    message.textContent = 'เฉพาะแอดมินระบบที่จัดการตำแหน่งนี้ได้';
  }
  function render(data) {
    const pending = document.getElementById('systemAdminInvitations');
    pending.replaceChildren();
    for (const invitation of data.invitations || []) {
      const row = document.createElement('li'), label = document.createElement('span'), cancel = document.createElement('button');
      label.className = 'system-admin-member';
      const address = document.createElement('span'), state = document.createElement('span');
      address.className = 'system-admin-email'; address.textContent = invitation.email;
      state.className = 'system-admin-scope'; state.textContent = 'รอรับคำเชิญ';
      label.append(address, state);
      cancel.type = 'button'; cancel.className = 'btn-ghost'; cancel.textContent = 'ยกเลิกคำเชิญ';
      cancel.setAttribute('aria-label', 'ยกเลิกคำเชิญของ ' + invitation.email);
      cancel.addEventListener('click', () => askConfirmation('cancelInvite', invitation.email, invitation.invitationId));
      row.append(label, cancel); pending.append(row);
    }
    document.getElementById('systemAdminMemberCount').textContent = `(${data.members.length})`;
    document.getElementById('systemAdminInvitationCount').textContent = `(${(data.invitations || []).length})`;
    initialized = data.initialized;
    membersEmpty.hidden = data.members.length > 0;
    invitationsEmpty.hidden = (data.invitations || []).length > 0;
    list.replaceChildren();
    for (const member of data.members) {
      const row = document.createElement('li'), label = document.createElement('span'), remove = document.createElement('button');
      label.className = 'system-admin-member';
      const address = document.createElement('span'), scope = document.createElement('span'), avatar = document.createElement('span');
      avatar.className = 'system-admin-avatar'; avatar.setAttribute('aria-hidden', 'true'); avatar.textContent = (member.email || '?').slice(0,1).toUpperCase();
      address.className = 'system-admin-email'; address.textContent = member.email;
      scope.className = 'system-admin-scope'; scope.textContent = member.uid === user()?.uid ? 'บัญชีของคุณ · จัดการได้ทุกปี' : 'จัดการได้ทุกปีการศึกษา';
      label.append(address, scope);
      remove.type = 'button'; remove.className = 'btn-ghost system-admin-remove'; remove.textContent = 'ถอนตำแหน่ง';
      remove.setAttribute('aria-label', 'ถอนตำแหน่งแอดมินของ ' + member.email);
      remove.dataset.lastAdmin = String(data.members.length === 1);
      remove.addEventListener('click', () => askConfirmation('revoke', member.email));
      const identity = document.createElement('div'); identity.className = 'system-admin-identity'; identity.append(avatar, label);
      const actions = document.createElement('div'); actions.className = 'system-admin-row-actions';
      if (data.members.length === 1) { const reason = document.createElement('span'); reason.className = 'system-admin-protected'; reason.textContent = 'ผู้ดูแลคนสุดท้าย'; actions.append(reason); remove.title = 'ต้องมีผู้ดูแลอย่างน้อย 1 คน'; }
      actions.append(remove); row.append(identity, actions); list.append(row);
    }
    controls();
  }
  async function run(action, email, invitationId, cursor) {
    if (!allowed() || busy) return;
    const current = user(), version = ++generation;
    let refreshHistory = false;
    if (action === 'history') historyEmpty.hidden = true;
    if (action === 'list') membersEmpty.hidden = invitationsEmpty.hidden = true;
    loadingAction = ['list','history'].includes(action) ? action : ''; appendingHistory = action === 'history' && !!cursor;
    busy = true; controls();
    const output = action === 'history' ? historyStatus : action === 'invite' ? document.getElementById('systemAdminInviteStatus') : ['revoke','cancelInvite'].includes(action) ? document.getElementById('systemAdminConfirmStatus') : message;
    output.textContent = action === 'history' ? 'กำลังโหลดประวัติ...' : action === 'list' ? 'กำลังโหลดรายชื่อ...' : 'กำลังบันทึก...';
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const token = await current.getIdToken();
      if (version !== generation || current.uid !== user()?.uid || !allowed()) return;
      const projectId = window.sgcuAuth?.auth?.app?.options?.projectId;
      if (!/^[a-z][a-z0-9-]+$/.test(projectId || '')) throw Error('ยังไม่ได้ตั้งค่าบริการแอดมินระบบ');
      const endpoint = window.sgcuMeetingEmulator ? 'http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/systemAdmins' : `https://asia-southeast1-${projectId}.cloudfunctions.net/systemAdmins`;
      if (!endpoint) throw Error('ยังไม่ได้ตั้งค่าบริการแอดมินระบบ');
      const response = await (globalThis.sgcuMigrationFetch || fetch)(endpoint, { method: 'POST', signal: controller.signal,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...(email ? { email } : {}), ...(invitationId ? { invitationId } : {}), ...(cursor ? { cursor } : {}) }) });
      const data = await response.json();
      if (version !== generation || current.uid !== user()?.uid || !allowed()) return;
      if (!response.ok) throw Error(data.error || 'ทำรายการไม่สำเร็จ');
      if (action === 'history') { renderHistory(data, !!cursor); return true; }
      if (['revoke','cancelInvite'].includes(action)) { pendingAction = null; closeDialog(confirmModal); }
      resetHistory();
      refreshHistory = data.initialized && activeTab === 'history';
      render(data); loadedIdentity = current.uid;
      if (action === 'invite') { input.value = ''; inviteOpen = false; activeTab = lastPeopleTab = 'invitations'; }
      message.textContent = action === 'list' ? (data.initialized ? '' : 'ยังไม่ได้ตั้งค่าแอดมินระบบเริ่มต้น') : 'บันทึกเรียบร้อย';
      return true;
    } catch (error) {
      if (version === generation && current.uid === user()?.uid) output.textContent = error.name === 'AbortError' ? 'ยังยืนยันผลไม่ได้ กรุณารีเฟรชรายชื่อก่อนทำรายการซ้ำ' : error.message;
    } finally {
      clearTimeout(timeout);
      if (version === generation) { busy = false; loadingAction = ''; appendingHistory = false; controls(); if (refreshHistory && allowed() && activeTab === 'history') void run('history'); }
    }
  }
  for (const [id, name] of [['Members','members'],['Invitations','invitations'],['History','history']]) {
    document.getElementById('systemAdminMobile'+id).addEventListener('click', () => {
      if (!allowed() || busy) return;
      activeTab = name; if (name !== 'history') lastPeopleTab = name; controls();
      if (name === 'history' && !historyLoaded) void run('history');
    });
  }
  document.getElementById('systemAdminMobileRefresh').addEventListener('click', () => { void run(activeTab === 'history' ? 'history' : 'list'); });
  document.getElementById('systemAdminMobileInvite').addEventListener('click', () => inviteToggle.click());
  const mainTabIds = ['systemAdminManageTab','systemAdminHistoryTab'];
  mainTabIds.forEach((id, index) => {
    const tab = document.getElementById(id);
    tab.addEventListener('click', () => {
      if (!allowed() || busy) return;
      if (activeTab !== 'history') lastPeopleTab = activeTab;
      activeTab = index ? 'history' : lastPeopleTab; controls();
      if (activeTab === 'history' && !historyLoaded) void run('history');
    });
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key) || busy) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1-index;
      const target = document.getElementById(mainTabIds[next]); target.click(); target.focus();
    });
  });
  const tabIds = ['systemAdminMembersTab','systemAdminInvitationsTab'];
  tabIds.forEach((id, index) => {
    const tab = document.getElementById(id);
    tab.addEventListener('click', () => { if (!allowed() || busy) return; activeTab = lastPeopleTab = ['members','invitations'][index]; controls(); });
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key) || busy) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabIds.length-1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabIds.length) % tabIds.length;
      const target = document.getElementById(tabIds[next]); target.click(); target.focus();
    });
  });
  inviteToggle.addEventListener('click', () => {
    if (!allowed() || busy) return;
    document.getElementById('systemAdminInviteStatus').textContent = '';
    inviteOpen = !inviteOpen; controls();
    if (inviteOpen) input.focus();
  });
  document.getElementById('systemAdminEmptyInvite').addEventListener('click', () => { if (!allowed() || busy) return; document.getElementById('systemAdminInviteStatus').textContent = ''; inviteOpen = true; controls(); input.focus(); });
  document.getElementById('systemAdminEmptyRefresh').addEventListener('click', () => { void run('list'); });
  inviteCancel.addEventListener('click', () => { if (busy) return; inviteOpen = false; controls(); (matchMedia('(max-width:640px)').matches ? document.getElementById('systemAdminMobileInvite') : inviteToggle).focus(); });
  document.getElementById('systemAdminHistoryRefresh').addEventListener('click', () => { void run('history'); });
  historyMore.addEventListener('click', () => { if (historyCursor) void run('history', undefined, undefined, historyCursor); });
  form.addEventListener('submit', event => { event.preventDefault(); if (form.reportValidity()) void run('invite', input.value.trim().toLowerCase()); });
  const cancelConfirmation = () => { if (busy) return; pendingAction = null; closeDialog(confirmModal); };
  document.getElementById('systemAdminConfirmClose').addEventListener('click', cancelConfirmation);
  document.getElementById('systemAdminConfirmCancel').addEventListener('click', cancelConfirmation);
  document.getElementById('systemAdminConfirmSubmit').addEventListener('click', () => {
    if (!pendingAction || busy || !allowed() || pendingAction.uid !== user()?.uid) return;
    void run(pendingAction.action, pendingAction.email, pendingAction.invitationId);
  });
  for (const [dialog, dismiss] of [[inviteModal, () => inviteCancel.click()], [confirmModal, cancelConfirmation]]) {
    let outsidePress = false;
    const outside = event => { const r = dialog.getBoundingClientRect(); return event.target === dialog && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom); };
    dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
    dialog.addEventListener('pointerdown', event => { outsidePress = event.button === 0 && outside(event); });
    dialog.addEventListener('pointercancel', () => { outsidePress = false; });
    dialog.addEventListener('click', event => { const close = outsidePress && outside(event); outsidePress = false; if (close) dismiss(); });
  }

  initialize.addEventListener('click', async () => {
    const uid = user()?.uid;
    if (window.confirm('ตั้งค่าบัญชีนี้เป็นแอดมินระบบเริ่มต้น และเปลี่ยนไปใช้ทะเบียนแอดมินกลาง?') && uid === user()?.uid) await run('initialize');
  });
  window.sgcuPullRefresh?.register('system-admin-staff', async () => {
    if (!await run(activeTab === 'history' ? 'history' : 'list')) throw Error('admin list unavailable');
  }, () => allowed() && !busy && !inviteOpen);
  refresh.addEventListener('click', () => { void run('list'); });
  const sync = () => {
    if (!allowed()) return clear();
    controls();
    if (!busy && loadedIdentity !== user()?.uid) void run('list');
  };
  window.addEventListener('sgcu:system-admin-updated', sync);
  window.addEventListener('sgcu:page-active', event => { if (event.detail?.page === 'system-admin-staff') { loadedIdentity = ''; sync(); } });
  sync();
})();
