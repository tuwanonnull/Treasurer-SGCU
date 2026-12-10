// Display permissions only; all writes are independently authorized on the server.
export function setupSystemAdminAccess({ auth, db, doc, onSnapshot, onAuthStateChanged, target = window }) {
  let state = { ready: false, initialized: true, active: false, uid: '', email: '' };
  let generation = 0, stopStatus, stopGrant;
  const emit = () => target.dispatchEvent(new CustomEvent('sgcu:system-admin-updated', { detail: { ...state } }));
  const api = {
    get state() { return { ...state }; },
    isAdmin(email = auth.currentUser?.email) {
      return state.ready && state.uid === auth.currentUser?.uid && state.email === String(email || '').toLowerCase() &&
        (state.active || (!state.initialized && state.email === 'tuwanon.kimchiang@gmail.com'));
    },
    isLegacyHead(email) {
      return state.ready && !state.initialized && ['tuwanon.kimchiang@gmail.com', 'treasurer.sgcu68@gmail.com'].includes(String(email || '').toLowerCase());
    }
  };
  target.sgcuSystemAdminAccess = api;
  onAuthStateChanged(auth, user => {
    const version = ++generation;
    stopStatus?.(); stopGrant?.();
    state = { ready: false, initialized: true, active: false, uid: user?.uid || '', email: (user?.email || '').toLowerCase() };
    emit();
    if (!user) return;
    let statusReady = false, grantReady = false;
    const failed = () => { if (version === generation) { state.ready = false; state.active = false; emit(); } };
    stopStatus = onSnapshot(doc(db, (globalThis.sgcuPeopleLayout?.collection("systemAccess") || "systemAccess"), 'status'), { includeMetadataChanges: true }, snap => {
      if (version !== generation) return;
      // Cached permissions must not keep granting access after loss of connectivity.
      statusReady = !snap.metadata?.fromCache;
      state.initialized = snap.exists(); state.ready = statusReady && grantReady; emit();
    }, failed);
    stopGrant = onSnapshot(doc(db, (globalThis.sgcuPeopleLayout?.collection("systemAdminGrants") || "systemAdminGrants"), user.uid), { includeMetadataChanges: true }, snap => {
      if (version !== generation) return;
      const grant = snap.data(); grantReady = !snap.metadata?.fromCache;
      state.active = user.emailVerified === true && grant?.active === true && grant.uid === user.uid && grant.email === state.email;
      state.ready = statusReady && grantReady; emit();
    }, failed);
  });
  return api;
}
