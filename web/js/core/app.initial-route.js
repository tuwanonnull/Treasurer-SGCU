/* Retain a signed-in deep link until the initial account reads settle. */
(() => {
  const target = location.hash.slice(1);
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
    if (!window.sgcuTourAccount?.().ready || profile?.isLoading || !profile?.isAuthenticated) return;
    if (!profile.isComplete) return stop();
    if (document.getElementById('appLoader')?.getAttribute('aria-busy') === 'true') return;
    if (!window.sgcuTourNavigation?.navigate) return;
    stop();
    // The normal router still enforces current permissions, mode and consent.
    void window.sgcuTourNavigation.navigate(target);
  };
  document.addEventListener('click', onNavigate, true);
  const timer = setInterval(tick, 100);
})();
