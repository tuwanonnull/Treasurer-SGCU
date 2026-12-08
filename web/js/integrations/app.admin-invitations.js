// A separate in-memory Auth session verifies invitees without granting main-app access.
export function setupAdminInvitations({ auth, mainAuth, signInWithPopup, GoogleAuthProvider, signOut, updateCurrentUser, emulator, target = window }) {
  const byId = id => document.getElementById(id);
  const open = byId('adminInviteOpen'), panel = byId('adminInvitePanel'), verify = byId('adminInviteVerify');
  const form = byId('adminInviteAcceptForm'), status = byId('adminInviteStatus'), close = byId('adminInviteClose'), proceed = byId('adminInviteContinue');
  if (!open || !panel || !form) return;
  let busy = false, invitationId = '', accepted = false, generation = 0, view = 'verify', nextFocus = null;
  const identity = byId('adminInviteIdentity'), email = byId('adminInviteEmail'), inviter = byId('adminInviteInviter');
  const controls = () => {
    panel.querySelectorAll('button,input').forEach(el => { el.disabled = busy; });
    form.hidden = !invitationId || accepted;
    proceed.hidden = !accepted;
    panel.setAttribute('aria-busy', String(busy));
    panel.dataset.state = view;
    open.setAttribute('aria-expanded', String(!panel.hidden));
    verify.hidden = accepted;
    verify.classList.toggle('btn-primary', !invitationId);
    verify.classList.toggle('btn-ghost', !!invitationId);
    byId('adminInviteVerifyHelp').hidden = !!invitationId || accepted;
    identity.hidden = !email.textContent || !invitationId || accepted;
    byId('adminInviteStateIcon').hidden = !['missing','accepted'].includes(view);
    const step = accepted ? 3 : invitationId ? 2 : 1;
    panel.querySelectorAll('[data-invite-step]').forEach(el => {
      const number = Number(el.dataset.inviteStep);
      el.classList.toggle('is-complete', number < step);
      if (number === step) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current');
    });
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
    catch (error) { if (version === generation) { view = 'error'; status.textContent = error.name === 'AbortError' ? 'ยังยืนยันผลไม่ได้ กรุณาลองอีกครั้ง ระบบจะไม่รับตำแหน่งซ้ำ' : error.message; nextFocus = status; } }
    finally { if (version === generation) { busy = false; controls(); nextFocus?.focus(); nextFocus = null; } }
  }
  async function hidePanel() {
    panel.classList.add('is-closing');
    await Promise.allSettled(panel.getAnimations().map(animation => animation.finished));
    panel.close(); panel.hidden = true; panel.classList.remove('is-closing');
  }
  open.addEventListener('click', () => { if (busy || panel.open) return; panel.hidden = false; panel.showModal(); controls(); (accepted ? proceed : invitationId ? byId('adminInviteFirstName') : verify).focus(); });
  close.addEventListener('click', async () => {
    if (busy) return;
    busy = true; controls();
    await hidePanel();
    busy = false;
    generation++; invitationId = ''; accepted = false; view = 'verify'; email.textContent = inviter.textContent = ''; form.reset(); status.textContent = '';
    void signOut(auth).catch(() => {}); controls(); open.focus();
  });
  panel.addEventListener('cancel', event => { event.preventDefault(); if (!busy) close.click(); });
  let backdropPress = false;
  const outsidePanel = event => {
    const rect = panel.getBoundingClientRect();
    return event.target === panel && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom);
  };
  panel.addEventListener('pointerdown', event => { backdropPress = event.button === 0 && outsidePanel(event); });
  panel.addEventListener('pointercancel', () => { backdropPress = false; });
  panel.addEventListener('click', event => {
    const dismiss = backdropPress && outsidePanel(event);
    backdropPress = false;
    if (dismiss && !busy) close.click();
  });
  verify.addEventListener('click', () => perform(async () => {
    invitationId = ''; accepted = false; view = 'loading'; email.textContent = inviter.textContent = ''; form.reset(); status.textContent = 'กำลังตรวจสอบคำเชิญ...'; controls();
    const provider = new GoogleAuthProvider(); provider.setCustomParameters({prompt:'select_account'});
    await signInWithPopup(auth, provider);
    const result = await request('invitation');
    if (result.status === 'pending') {
      invitationId = result.invitationId; view = 'details';
      email.textContent = result.email; inviter.textContent = result.invitedBy || 'แอดมินระบบ';
      status.textContent = 'ตรวจสอบคำเชิญแล้ว กรุณากรอกข้อมูลเพื่อรับตำแหน่ง'; nextFocus = byId('adminInviteFirstName');
    } else if (result.status === 'accepted') {
      accepted = true; view = 'accepted'; nextFocus = proceed; status.textContent = 'บัญชีนี้รับตำแหน่งแล้ว สามารถเข้าสู่ระบบเพื่อตรวจสอบสิทธิ์ปัจจุบัน';
    } else { view = 'missing'; nextFocus = status; status.textContent = result.status === 'cancelled' ? 'คำเชิญของบัญชีนี้ถูกยกเลิกแล้ว' : 'ไม่พบคำเชิญสำหรับบัญชีนี้ กรุณาติดต่อแอดมิน'; }
  }));
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!invitationId || !form.reportValidity()) return;
    const profile = Object.fromEntries(new FormData(form));
    void perform(async () => {
      await request('acceptInvite', {invitationId,profile});
      accepted = true; view = 'accepted'; nextFocus = proceed; form.reset(); status.textContent = 'รับตำแหน่งเรียบร้อย กดเข้าสู่ระบบเพื่อเริ่มใช้งาน';
    });
  });
  proceed.addEventListener('click', () => perform(async () => {
    if (!accepted || !auth.currentUser) return;
    if (mainAuth.currentUser && mainAuth.currentUser.uid !== auth.currentUser.uid && !target.confirm('เปลี่ยนไปใช้บัญชีที่รับตำแหน่งแอดมิน?')) return;
    await updateCurrentUser(mainAuth, auth.currentUser);
    await hidePanel(); invitationId = ''; accepted = false; view = 'verify'; email.textContent = inviter.textContent = ''; await signOut(auth);
    status.textContent = ''; open.focus();
  }));
  controls();
}
