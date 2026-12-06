// The registry is authoritative. Historical actors are retained for project audit/backup validation.
export const INITIAL_ADMIN_EMAIL = 'tuwanon.kimchiang@gmail.com';
export const LEGACY_HEAD_EMAILS = [INITIAL_ADMIN_EMAIL, 'treasurer.sgcu68@gmail.com'];
export async function readSystemAdminAccess(db, uid, email = null, tx = null) {
  const ref = db.collection('systemAccess').doc('administrators');
  const statusRef = db.collection('systemAccess').doc('status');
  const [snap, status] = await Promise.all([tx ? tx.get(ref) : ref.get(), tx ? tx.get(statusRef) : statusRef.get()]);
  const data = snap.data() || {};
  const member = (data.members || []).find(item => item.uid === uid && (!email || item.email === email.toLowerCase()));
  return { initialized: snap.exists === true || status.exists === true, active: !!member, member, actors: data.actors || {}, members: data.members || [] };
}
