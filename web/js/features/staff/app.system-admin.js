(function () {
  const panel = document.getElementById('systemAdminPanel');
  if (!panel || panel.dataset.mounted) return;
  panel.dataset.mounted = 'true';
  const form = document.getElementById('systemAdminForm'), input = document.getElementById('systemAdminEmail');
  const message = document.getElementById('systemAdminMessage'), list = document.getElementById('systemAdminMembers');
  const initialize = document.getElementById('systemAdminInitialize'), refresh = document.getElementById('systemAdminRefresh');
  const history = document.getElementById('systemAdminHistory'), historyEvents = document.getElementById('systemAdminHistoryEvents');
  const historyStatus = document.getElementById('systemAdminHistoryStatus'), historyMore = document.getElementById('systemAdminHistoryMore');
  let historyLoaded = false, historyCursor = null;
  const historyIds = new Set();
  function resetHistory() {
    historyLoaded = false; historyCursor = null; historyIds.clear(); historyEvents.replaceChildren(); historyStatus.textContent = ''; historyMore.hidden = true;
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
      row.textContent = `${time} · ${labels[event.action] || 'รายการอื่น'} · ผู้ดำเนินการ: ${event.actorEmail || 'ไม่ระบุ'} · บัญชีที่เกี่ยวข้อง: ${event.targetEmail || 'ไม่ระบุ'}`;
      historyEvents.append(row);
    }
    historyCursor = data.nextCursor || null; historyLoaded = true; historyMore.hidden = !historyCursor;
    historyStatus.textContent = historyIds.size ? `แสดง ${historyIds.size} รายการ${historyCursor ? '' : ' · ครบแล้ว'}` : 'ยังไม่มีประวัติการจัดการแอดมิน';
  }
  let generation = 0, busy = false, loadedIdentity = '', initialized = false;
  const user = () => window.sgcuAuth?.auth?.currentUser;
  const allowed = () => window.sgcuSystemAdminAccess?.isAdmin() === true;
  function controls() {
    form.hidden = !allowed() || !initialized;
    initialize.hidden = !allowed() || initialized;
    refresh.hidden = !allowed();
    history.hidden = !allowed() || !initialized;
    panel.querySelectorAll('button,input').forEach(el => { el.disabled = busy || !allowed() || el.dataset.lastAdmin === 'true'; });
    panel.setAttribute('aria-busy', String(busy));
  }
  function clear() {
    resetHistory(); history.open = false;
    generation++; busy = false; loadedIdentity = ''; initialized = false;
    list.replaceChildren(); document.getElementById('systemAdminInvitations').replaceChildren(); input.value = ''; controls();
    message.textContent = 'เฉพาะแอดมินระบบที่จัดการตำแหน่งนี้ได้';
  }
  function render(data) {
    const pending = document.getElementById('systemAdminInvitations');
    pending.replaceChildren();
    for (const invitation of data.invitations || []) {
      const row = document.createElement('li'), label = document.createElement('span'), cancel = document.createElement('button');
      label.textContent = invitation.email + ' · รอรับคำเชิญ';
      cancel.type = 'button'; cancel.className = 'btn-ghost'; cancel.textContent = 'ยกเลิกคำเชิญ';
      cancel.setAttribute('aria-label', 'ยกเลิกคำเชิญของ ' + invitation.email);
      cancel.addEventListener('click', () => {
        if (!allowed() || busy || !window.confirm('ยกเลิกคำเชิญของ ' + invitation.email + '?')) return;
        void run('cancelInvite', invitation.email, invitation.invitationId);
      });
      row.append(label, cancel); pending.append(row);
    }
    initialized = data.initialized;
    list.replaceChildren();
    for (const member of data.members) {
      const row = document.createElement('li'), label = document.createElement('span'), remove = document.createElement('button');
      label.className = 'system-admin-member';
      const address = document.createElement('span'), scope = document.createElement('span');
      address.className = 'system-admin-email'; address.textContent = member.email;
      scope.className = 'system-admin-scope'; scope.textContent = 'แอดมินระบบ · ทุกปีการศึกษา';
      label.append(address, scope);
      remove.type = 'button'; remove.className = 'btn-ghost'; remove.textContent = 'ถอนตำแหน่ง';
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
      row.append(label, remove); list.append(row);
    }
    controls();
  }
  async function run(action, email, invitationId, cursor) {
    if (!allowed() || busy) return;
    const current = user(), version = ++generation;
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
      if (action !== 'list') { resetHistory(); history.open = false; }
      render(data); loadedIdentity = current.uid;
      if (action === 'invite') input.value = '';
      message.textContent = action === 'list' ? (data.initialized ? 'รายชื่อแอดมินระบบปัจจุบัน' : 'ยังไม่ได้ตั้งค่าแอดมินระบบเริ่มต้น') : 'บันทึกเรียบร้อย';
    } catch (error) {
      if (version === generation && current.uid === user()?.uid) output.textContent = error.name === 'AbortError' ? 'ยังยืนยันผลไม่ได้ กรุณารีเฟรชรายชื่อก่อนทำรายการซ้ำ' : error.message;
    } finally {
      clearTimeout(timeout);
      if (version === generation) { busy = false; controls(); }
    }
  }
  history.addEventListener('toggle', () => { if (history.open && !historyLoaded) void run('history'); });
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
  window.addEventListener('sgcu:page-active', event => { if (event.detail?.page === 'staff-approval') { loadedIdentity = ''; sync(); } });
  sync();
})();
