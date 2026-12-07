import { randomUUID } from 'node:crypto';
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const cleanProfile = value => {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k => !['firstName','lastName','nickname','phone'].includes(k))) fail(400, 'ข้อมูลส่วนตัวไม่ถูกต้อง');
  const result = {};
  for (const key of ['firstName','lastName','nickname','phone']) {
    if (typeof value[key] !== 'string' || !value[key].trim() || value[key].trim().length > 100) fail(400, 'กรุณากรอกชื่อ นามสกุล ชื่อเล่น และเบอร์โทรให้ครบ');
    result[key] = value[key].trim();
  }
  if (!/^0\d{9}$/.test(result.phone)) fail(400, 'กรุณากรอกเบอร์โทร 10 หลัก เริ่มด้วย 0');
  return result;
};
export async function manageAdminInvitations(caller, input, { db, timestamp }) {
  const { action } = input;
  const fields = { invite:['action','email'], cancelInvite:['action','email','invitationId'], invitation:['action'], acceptInvite:['action','invitationId','profile'] };
  if (!fields[action] || Object.keys(input).some(key => !fields[action].includes(key))) fail(400, 'คำสั่งไม่ถูกต้อง');
  const managing = action === 'invite' || action === 'cancelInvite';
  const email = managing ? String(input.email || '').trim().toLowerCase() : caller.email.toLowerCase();
  if (email.length > 254 || !/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(email)) fail(400, 'อีเมลไม่ถูกต้อง');
  const profile = action === 'acceptInvite' ? cleanProfile(input.profile) : null;
  const registryRef = db.collection('systemAccess').doc('administrators');
  const inviteRef = db.collection('systemAdminInvitations').doc(email);
  const invitationId = randomUUID();
  return db.runTransaction(async tx => {
    const registry = await tx.get(registryRef), snapshot = await tx.get(inviteRef);
    const data = registry.data() || {}, members = data.members || [], invitations = data.invitations || [];
    const invite = snapshot.data();
    const isAdmin = members.some(m => m.uid === caller.uid && m.email === caller.email.toLowerCase());
    if (managing && !isAdmin) fail(403, 'เฉพาะแอดมินระบบ');
    if (action === 'invitation') return {
      status: invite?.status || 'none', email,
      ...(invite?.status === 'pending' ? { invitationId: invite.invitationId, invitedBy: invite.invitedBy } : {})
    };
    if (action === 'invite') {
      if (members.some(m => m.email === email)) fail(409, 'บัญชีนี้เป็นแอดมินระบบแล้ว');
      if (invite?.status === 'pending') fail(409, 'มีคำเชิญที่รอรับอยู่แล้ว');
      if (members.length + invitations.length >= 20) fail(409, 'รองรับแอดมินและคำเชิญรวมสูงสุด 20 บัญชี');
      const at = timestamp();
      tx.set(inviteRef, { email, invitationId, status:'pending', invitedBy:caller.email.toLowerCase(), createdAt:at, updatedAt:at });
      const next = [...invitations, {email, invitationId}];
      tx.set(registryRef, {invitations:next}, {merge:true});
      tx.create(db.collection('systemAdminAudit').doc(), {action, actorUid:caller.uid, actorEmail:caller.email.toLowerCase(), targetEmail:email, invitationId, at});
      return {initialized:true, members, invitations:next};
    }
    if (!invite || typeof input.invitationId !== 'string' || invite.invitationId !== input.invitationId) fail(409, 'คำเชิญเปลี่ยนแล้ว กรุณาตรวจสอบใหม่');
    if (action === 'acceptInvite' && invite.status === 'accepted' && invite.acceptedBy === caller.uid && isAdmin) return {accepted:true};
    if (invite.status !== 'pending') fail(409, 'คำเชิญนี้ไม่พร้อมใช้งานแล้ว');
    const remaining = invitations.filter(i => i.invitationId !== invite.invitationId);
    const at = timestamp();
    if (action === 'cancelInvite') {
      tx.set(inviteRef, {status:'cancelled', updatedAt:at}, {merge:true});
      tx.set(registryRef, {invitations:remaining}, {merge:true});
      tx.create(db.collection('systemAdminAudit').doc(), {action, actorUid:caller.uid, actorEmail:caller.email.toLowerCase(), targetEmail:email, invitationId:invite.invitationId, at});
      return {initialized:true, members, invitations:remaining};
    }
    if (!registry.exists || !members.length || !invitations.some(i => i.invitationId === invite.invitationId && i.email === email)) fail(409, 'คำเชิญไม่พร้อมใช้งาน กรุณาติดต่อแอดมิน');
    if (members.some(m => m.email === email || m.uid === caller.uid)) fail(409, 'บัญชีนี้เป็นแอดมินระบบแล้ว');
    if (members.length >= 20) fail(409, 'จำนวนแอดมินเต็มแล้ว');
    const staffRef = db.collection('staffProfiles').doc(email);
    const staff = await tx.get(staffRef);
    if (staff.data()?.active === false || staff.data()?.disabled === true) fail(403, 'บัญชีถูกปิดใช้งาน กรุณาติดต่อแอดมิน');
    const name = `${profile.firstName} ${profile.lastName}`;
    tx.set(registryRef, {members:[...members, {uid:caller.uid,email}], invitations:remaining,
      actors:{...(data.actors || {}), [caller.uid]:{id:caller.uid,role:'admin',name}}, updatedAt:at, updatedBy:caller.uid}, {merge:true});
    tx.set(db.collection('systemAdminGrants').doc(caller.uid), {uid:caller.uid,email,active:true,positionId:'system-admin',updatedAt:at});
    tx.set(db.collection('userProfiles').doc(caller.uid), {...profile,profileType:'personal',uid:caller.uid,email,updatedAt:at}, {merge:true});
    tx.set(staffRef, {email,name,nick:profile.nickname,phone:profile.phone,
      systemPosition:{id:'system-admin',name:'แอดมินระบบ',scope:'system',uid:caller.uid}}, {merge:true});
    tx.set(inviteRef, {status:'accepted',acceptedBy:caller.uid,acceptedAt:at,updatedAt:at}, {merge:true});
    tx.create(db.collection('systemAdminAudit').doc(), {action,actorUid:caller.uid,actorEmail:email,targetUid:caller.uid,targetEmail:email,invitationId:invite.invitationId,at});
    return {accepted:true};
  });
}
