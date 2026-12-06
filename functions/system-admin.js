// System positions are managed only by this service, never by the annual staff editor.
export const SYSTEM_ADMIN_POSITION = 'system-admin';
import { INITIAL_ADMIN_EMAIL } from './system-admin-access.js';
export { INITIAL_ADMIN_EMAIL };
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
export async function manageSystemAdmins(header, input, { auth, db, timestamp }) {
  if (!/^Bearer [^\s]+$/.test(header || '')) fail(401, 'กรุณาเข้าสู่ระบบใหม่');
  let caller, token;
  try {
    token = await auth.verifyIdToken(header.slice(7), true);
    caller = await auth.getUser(token.uid);
  } catch { fail(401, 'กรุณาเข้าสู่ระบบใหม่'); }
  if (caller.uid !== token.uid || caller.disabled || !caller.emailVerified || token.email_verified !== true ||
      !caller.email || caller.email.toLowerCase() !== token.email?.toLowerCase()) fail(403, 'บัญชีไม่พร้อมใช้งาน');
  const { action, email } = input || {};
  if (!['list', 'initialize', 'grant', 'revoke'].includes(action) ||
      Object.keys(input).some(key => !['action','email'].includes(key))) fail(400, 'คำสั่งไม่ถูกต้อง');
  let target;
  if (action === 'initialize') target = caller;
  if (action === 'grant' || action === 'revoke') {
    if (typeof email !== 'string' || email.length > 254 || !/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(email)) fail(400, 'อีเมลไม่ถูกต้อง');
    // Authorization is checked again inside the transaction below.
    const check = await db.collection('systemAccess').doc('administrators').get();
    if (!check.data()?.members?.some(member => member.uid === caller.uid && member.email === caller.email.toLowerCase())) fail(403, 'เฉพาะแอดมินระบบ');
    if (action === 'grant') {
      try { target = await auth.getUserByEmail(email.toLowerCase()); }
      catch (error) { if (error.code === 'auth/user-not-found') fail(400, 'บัญชีนี้ยังไม่ได้ลงทะเบียน'); throw error; }
      if (target.disabled || !target.emailVerified) fail(400, 'บัญชีต้องยืนยันอีเมลและไม่ถูกปิดใช้งาน');
    }
  }
  const ref = db.collection('systemAccess').doc('administrators');
  return db.runTransaction(async tx => {
    const snapshot = await tx.get(ref);
    const status = await tx.get(db.collection('systemAccess').doc('status'));
    const members = snapshot.data()?.members || [];
    const authorized = members.some(member => member.uid === caller.uid && member.email === caller.email.toLowerCase());
    const bootstrap = !snapshot.exists && !status.exists && caller.email.toLowerCase() === INITIAL_ADMIN_EMAIL;
    if (!authorized && !bootstrap) fail(403, 'เฉพาะแอดมินระบบ');
    if (action === 'list') return { initialized: snapshot.exists, members };
    if (action === 'initialize' && !bootstrap) fail(409, 'ตั้งค่าตำแหน่งแอดมินระบบแล้ว');
    if (action !== 'initialize' && !snapshot.exists) fail(409, 'กรุณาตั้งค่าแอดมินระบบก่อน');
    if (action === 'revoke') {
      target = members.find(member => member.email === email.toLowerCase());
      if (!target) fail(404, 'ไม่พบแอดมินระบบ');
    }
    const targetEmail = target.email.toLowerCase();
    const existing = members.find(member => member.uid === target.uid || member.email === targetEmail);
    if (action === 'grant' && existing) fail(409, 'บัญชีนี้เป็นแอดมินระบบแล้ว');
    const next = action === 'revoke' ? members.filter(member => member.uid !== target.uid)
      : [...members, { uid: target.uid, email: targetEmail }];
    if (!next.length) fail(409, 'ไม่สามารถถอนแอดมินระบบคนสุดท้าย');
    if (next.length > 20) fail(409, 'รองรับแอดมินระบบสูงสุด 20 บัญชี');
    const profileRef = db.collection('staffProfiles').doc(targetEmail);
    const profile = await tx.get(profileRef);
    if (action !== 'revoke' && (profile.data()?.disabled === true || profile.data()?.active === false)) fail(400, 'โปรไฟล์ Staff ถูกปิดใช้งาน');
    const at = timestamp();
    const actors = { ...(snapshot.data()?.actors || {}) };
    if (action !== 'revoke') actors[target.uid] = { id: target.uid, role: 'admin', name: target.displayName || targetEmail };
    tx.set(ref, { members: next, actors, updatedAt: at, updatedBy: caller.uid });
    tx.set(db.collection('systemAccess').doc('status'), { initialized: true });
    tx.set(db.collection('systemAdminGrants').doc(target.uid), {
      uid: target.uid, email: targetEmail, active: action !== 'revoke', positionId: SYSTEM_ADMIN_POSITION, updatedAt: at
    });
    // Separate from positions[] so annual catalog sync/copy cannot confer this role.
    tx.set(profileRef, { systemPosition: action === 'revoke' ? null : {
      id: SYSTEM_ADMIN_POSITION, name: 'แอดมินระบบ', scope: 'system', uid: target.uid
    }, ...(!profile.exists ? { email: targetEmail, name: target.displayName || targetEmail } : {}) }, { merge: true });
    tx.create(db.collection('systemAdminAudit').doc(), {
      action, actorUid: caller.uid, actorEmail: caller.email.toLowerCase(),
      targetUid: target.uid, targetEmail, positionId: SYSTEM_ADMIN_POSITION, at
    });
    return { initialized: true, members: next };
  });
}
