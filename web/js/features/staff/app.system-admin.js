(function () {
  const panel = document.getElementById('systemAdminPanel');
  if (!panel || panel.dataset.mounted) return;
  panel.dataset.mounted = 'true';
  const form = document.getElementById('systemAdminForm'), input = document.getElementById('systemAdminEmail');
  const message = document.getElementById('systemAdminMessage'), list = document.getElementById('systemAdminMembers');
  const initialize = document.getElementById('systemAdminInitialize'), refresh = document.getElementById('systemAdminRefresh');
  const history = document.getElementById('systemAdminHistory'), historyEvents = document.getElementById('systemAdminHistoryEvents');
  const historyStatus = document.getElementById('systemAdminHistoryStatus'), historyMore = document.getElementById('systemAdminHistoryMore');
  let historyCursor = null, inviteOpen = false;
  const inviteToggle = document.getElementById('systemAdminInviteToggle');
  const inviteCancel = document.getElementById('systemAdminInviteCancel');
  const historyIds = new Set();
  const membersEmpty = document.getElementById('systemAdminMembersEmpty'), invitationsEmpty = document.getElementById('systemAdminInvitationsEmpty'), historyEmpty = document.getElementById('systemAdminHistoryEmpty');
  function resetHistory() {
    historyEmpty.hidden = true;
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
    historyCursor = data.nextCursor || null; historyMore.hidden = !historyCursor;
    historyEmpty.hidden = historyIds.size > 0 || !!historyCursor;
    historyStatus.textContent = historyIds.size ? `แสดง ${historyIds.size} รายการ${historyCursor ? '' : ' · ครบแล้ว'}` : '';
  }
  let generation = 0, busy = false, loadedIdentity = '', initialized = false;
  const user = () => window.sgcuAuth?.auth?.currentUser;
  const allowed = () => window.sgcuSystemAdminAccess?.isAdmin() === true;
  function controls() {
    form.hidden = !allowed() || !initialized || !inviteOpen;
    inviteToggle.hidden = !allowed() || !initialized;
    inviteToggle.setAttribute('aria-expanded', String(!form.hidden));
    initialize.hidden = !allowed() || initialized;
    refresh.hidden = !allowed();
    history.hidden = !allowed() || !initialized;
    document.getElementById('systemAdminRoster').hidden = !allowed() || !initialized;
    document.getElementById('systemAdminPending').hidden = !allowed() || !initialized;
    panel.querySelectorAll('button,input').forEach(el => { el.disabled = busy || !allowed() || el.dataset.lastAdmin === 'true'; });
    panel.setAttribute('aria-busy', String(busy));
  }
  function clear() {
    resetHistory(); inviteOpen = false; membersEmpty.hidden = invitationsEmpty.hidden = true;
    generation++; busy = false; loadedIdentity = ''; initialized = false;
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
      cancel.addEventListener('click', () => {
        if (!allowed() || busy || !window.confirm('ยกเลิกคำเชิญของ ' + invitation.email + '?')) return;
        void run('cancelInvite', invitation.email, invitation.invitationId);
      });
      row.append(label, cancel); pending.append(row);
    }
    document.getElementById('systemAdminMemberCount').textContent = `${data.members.length} คน`;
    document.getElementById('systemAdminInvitationCount').textContent = `${(data.invitations || []).length} รายการ`;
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
      remove.addEventListener('click', async () => {
        if (!allowed() || busy) return;
        const identity = user()?.uid;
        const accepted = typeof SGCU_DIALOG !== 'undefined' && typeof SGCU_DIALOG.confirmDeletion === 'function'
          ? await SGCU_DIALOG.confirmDeletion({ confirmLabel: 'ถอนตำแหน่ง', title: 'ถอนตำแหน่งแอดมินระบบ', message: `ถอนตำแหน่งของ ${member.email}? ตำแหน่งประจำปีเดิมยังคงอยู่` })
          : window.confirm(`ถอนตำแหน่งแอดมินระบบของ ${member.email}? ตำแหน่งประจำปีเดิมยังคงอยู่`);
        if (accepted && identity === user()?.uid && allowed()) await run('revoke', member.email);
      });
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
    busy = true; controls();
    const output = action === 'history' ? historyStatus : message;
    output.textContent = action === 'history' ? 'กำลังโหลดประวัติ...' : action === 'list' ? 'กำลังโหลดรายชื่อ...' : 'กำลังบันทึก...';
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const token = await current.getIdToken();
      if (version !== generation || current.uid !== user()?.uid || !allowed()) return;
      const projectId = window.sgcuAuth?.auth?.app?.options?.projectId;
      if (!/^[a-z][a-z0-9-]+$/.test(projectId || '')) throw Error('ยังไม่ได้ตั้งค่าบริการแอดมินระบบ');
      const endpoint = window.sgcuMeetingEmulator ? 'http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/systemAdmins' : `https://asia-southeast1-${projectId}.cloudfunctions.net/systemAdmins`;
      if (!endpoint) throw Error('ยังไม่ได้ตั้งค่าบริการแอดมินระบบ');
      const response = await fetch(endpoint, { method: 'POST', signal: controller.signal,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...(email ? { email } : {}), ...(invitationId ? { invitationId } : {}), ...(cursor ? { cursor } : {}) }) });
      const data = await response.json();
      if (version !== generation || current.uid !== user()?.uid || !allowed()) return;
      if (!response.ok) throw Error(data.error || 'ทำรายการไม่สำเร็จ');
      if (action === 'history') { renderHistory(data, !!cursor); return; }
      resetHistory();
      refreshHistory = data.initialized;
      render(data); loadedIdentity = current.uid;
      if (action === 'invite') { input.value = ''; inviteOpen = false; }
      message.textContent = action === 'list' ? (data.initialized ? '' : 'ยังไม่ได้ตั้งค่าแอดมินระบบเริ่มต้น') : 'บันทึกเรียบร้อย';
    } catch (error) {
      if (version === generation && current.uid === user()?.uid) output.textContent = error.name === 'AbortError' ? 'ยังยืนยันผลไม่ได้ กรุณารีเฟรชรายชื่อก่อนทำรายการซ้ำ' : error.message;
    } finally {
      clearTimeout(timeout);
      if (version === generation) { busy = false; controls(); if (refreshHistory && allowed()) void run('history'); }
    }
  }
  inviteToggle.addEventListener('click', () => {
    if (!allowed() || busy) return;
    inviteOpen = !inviteOpen; controls();
    if (inviteOpen) input.focus();
  });
  document.getElementById('systemAdminEmptyInvite').addEventListener('click', () => { if (!allowed() || busy) return; inviteOpen = true; controls(); input.focus(); });
  document.getElementById('systemAdminEmptyRefresh').addEventListener('click', () => { void run('list'); });
  inviteCancel.addEventListener('click', () => { inviteOpen = false; controls(); inviteToggle.focus(); });
  document.getElementById('systemAdminHistoryRefresh').addEventListener('click', () => { void run('history'); });
  historyMore.addEventListener('click', () => { if (historyCursor) void run('history', undefined, undefined, historyCursor); });
  form.addEventListener('submit', event => { event.preventDefault(); if (form.reportValidity()) if (window.confirm('เชิญ ' + input.value.trim() + ' เป็นแอดมินระบบ? สิทธิ์จะเริ่มเมื่อเจ้าของบัญชียอมรับตำแหน่ง')) void run('invite', input.value.trim().toLowerCase()); });
  initialize.addEventListener('click', async () => {
    const uid = user()?.uid;
    if (window.confirm('ตั้งค่าบัญชีนี้เป็นแอดมินระบบเริ่มต้น และเปลี่ยนไปใช้ทะเบียนแอดมินกลาง?') && uid === user()?.uid) await run('initialize');
  });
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
