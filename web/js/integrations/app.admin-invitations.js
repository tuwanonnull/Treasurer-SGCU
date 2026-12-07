// A separate in-memory Auth session verifies invitees without granting main-app access.
export function setupAdminInvitations({ auth, mainAuth, signInWithPopup, GoogleAuthProvider, signOut, updateCurrentUser, emulator, target = window }) {
  const byId = id => document.getElementById(id);
  const open = byId('adminInviteOpen'), panel = byId('adminInvitePanel'), verify = byId('adminInviteVerify');
  const form = byId('adminInviteAcceptForm'), status = byId('adminInviteStatus'), close = byId('adminInviteClose'), proceed = byId('adminInviteContinue');
  if (!open || !panel || !form) return;
  let busy = false, invitationId = '', accepted = false, generation = 0;
  const controls = () => {
    panel.querySelectorAll('button,input').forEach(el => { el.disabled = busy; });
    form.hidden = !invitationId || accepted;
    proceed.hidden = !accepted;
    panel.setAttribute('aria-busy', String(busy));
  };
  async function request(action, extra = {}) {
    const user = auth.currentUser;
    if (!user?.emailVerified) throw Error('กรุณายืนยันบัญชี Google ก่อน');
    const endpoint = emulator ? 'http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/systemAdmins'
      : `https://asia-southeast1-${auth.app.options.projectId}.cloudfunctions.net/systemAdmins`;
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(endpoint, {method:'POST', signal:controller.signal, headers:{'Content-Type':'application/json',Authorization:'Bearer ' + await user.getIdToken()},body:JSON.stringify({action,...extra})});
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'ตรวจสอบคำเชิญไม่สำเร็จ');
      return data;
    } finally { clearTimeout(timer); }
  }
  async function perform(fn) {
    if (busy) return;
    const version = generation;
    busy = true; controls();
    try { await fn(version); }
    catch (error) { if (version === generation) status.textContent = error.name === 'AbortError' ? 'ยังยืนยันผลไม่ได้ กรุณาลองอีกครั้ง ระบบจะไม่รับตำแหน่งซ้ำ' : error.message; }
    finally { if (version === generation) { busy = false; controls(); } }
  }
  open.addEventListener('click', () => { panel.hidden = false; verify.focus(); });
  close.addEventListener('click', () => {
    if (busy) return;
    generation++; invitationId = ''; accepted = false; form.reset(); status.textContent = ''; panel.hidden = true;
    void signOut(auth).catch(() => {}); controls(); open.focus();
  });
  verify.addEventListener('click', () => perform(async () => {
    invitationId = ''; accepted = false; form.reset(); status.textContent = 'กำลังตรวจสอบคำเชิญ...';
    const provider = new GoogleAuthProvider(); provider.setCustomParameters({prompt:'select_account'});
    await signInWithPopup(auth, provider);
    const result = await request('invitation');
    if (result.status === 'pending') {
      invitationId = result.invitationId;
      status.textContent = `บัญชี ${result.email} ได้รับคำเชิญจาก ${result.invitedBy}`;
    } else if (result.status === 'accepted') {
      accepted = true; status.textContent = 'บัญชีนี้รับตำแหน่งแล้ว สามารถเข้าสู่ระบบเพื่อตรวจสอบสิทธิ์ปัจจุบัน';
    } else status.textContent = result.status === 'cancelled' ? 'คำเชิญของบัญชีนี้ถูกยกเลิกแล้ว' : 'ไม่พบคำเชิญสำหรับบัญชีนี้ กรุณาติดต่อแอดมิน';
  }));
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!invitationId || !form.reportValidity()) return;
    const profile = Object.fromEntries(new FormData(form));
    void perform(async () => {
      await request('acceptInvite', {invitationId,profile});
      accepted = true; form.reset(); status.textContent = 'รับตำแหน่งเรียบร้อย กดเข้าสู่ระบบเพื่อเริ่มใช้งาน';
    });
  });
  proceed.addEventListener('click', () => perform(async () => {
    if (!accepted || !auth.currentUser) return;
    if (mainAuth.currentUser && mainAuth.currentUser.uid !== auth.currentUser.uid && !target.confirm('เปลี่ยนไปใช้บัญชีที่รับตำแหน่งแอดมิน?')) return;
    await updateCurrentUser(mainAuth, auth.currentUser);
    panel.hidden = true; invitationId = ''; accepted = false; await signOut(auth);
    status.textContent = ''; open.focus();
  }));
  controls();
}
