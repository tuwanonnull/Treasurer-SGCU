/* Retain a signed-in deep link until the initial account reads settle. */
(() => {
  const hashPage = location.hash.slice(1);
  const target = hashPage === 'project-status-staff' ? 'treasurer-handover-staff' : hashPage;
  if (!target || ['home', 'about', 'news', 'login'].includes(target)) return;
  let stopped = false, owner = '', authResolved = false, unsubscribe;
  const deadline = Date.now() + 20000;
  const stop = () => {
    stopped = true;
    clearInterval(timer);
    unsubscribe?.();
    document.removeEventListener('click', onNavigate, true);
  };
  const onNavigate = event => {
    if (event.target?.closest?.('a[data-page], a[href^="#"], [data-staff-mode]')) stop();
  };
  const tick = () => {
    if (stopped) return;
    if (Date.now() >= deadline) return stop();
    const a = window.sgcuAuth;
    if (!a?.auth || !a.onAuthStateChanged) return;
    if (!unsubscribe) {
      unsubscribe = a.onAuthStateChanged(a.auth, user => {
        authResolved = true;
        if (!user || (owner && owner !== user.uid)) return stop();
        owner = user.uid;
      });
    }
    if (!authResolved || !owner) return;
    if (a.auth.currentUser?.uid !== owner) return stop();
    const profile = window.sgcuLoginProfileState;
    const account = window.sgcuTourAccount?.();
    if (!account?.ready || profile?.isLoading || !profile?.isAuthenticated) return;
    if (!profile.isComplete) return stop();
    if (document.getElementById('appLoader')?.getAttribute('aria-busy') === 'true') return;
    if (!window.sgcuTourNavigation?.navigate) return;
    stop();
    // Restore the menu together with a staff deep link, after permissions settle.
    const staffTarget = target.endsWith('-staff') || ['staff-manage', 'staff-approval'].includes(target);
    if (staffTarget && account.staffApproved && account.replayStaffPages?.includes(target)) {
      window.sgcuTourNavigation.setMode('staff');
    }
    // The normal router still enforces current permissions, mode and consent.
    void window.sgcuTourNavigation.navigate(target);
  };
  document.addEventListener('click', onNavigate, true);
  const timer = setInterval(tick, 100);
})();
