(() => {
  const handlers = new Map();
  const sources = new Map();
  const wrappers = new WeakMap();
  const dirtyForms = new WeakSet();
  const page = () => document.querySelector('.page-view.active')?.dataset.page || document.body.dataset.refreshPage;
  const visible = element => Boolean(element?.getClientRects().length) && getComputedStyle(element).visibility !== "hidden";
  const hint = document.createElement('div');
  hint.className = 'pull-refresh-hint';
  hint.setAttribute('role', 'status');
  const label = document.createElement('span');
  hint.append(label);
  document.querySelector('main').prepend(hint);
  const releaseDistance = 72;
  let gesture, running, timer;

  function register(name, read, enabled = () => true) {
    if (!handlers.has(name)) handlers.set(name, []);
    handlers.get(name).push({ read, enabled });
    if (page() === name) document.documentElement.classList.add("has-pull-refresh");
  }

  // Server reads of the same query also update Firestore's existing listeners.
  // Remove references when subscriptions change (including month, role or account).
  function store(name, original) {
    if (!original?.onSnapshot) return original;
    if (!wrappers.has(original)) wrappers.set(original, new Map());
    const cache = wrappers.get(original);
    if (cache.has(name)) return cache.get(name);
    const scoped = { ...original };
    cache.set(name, scoped);
    scoped.onSnapshot = (ref, ...args) => {
      const stop = original.onSnapshot(ref, ...args);
      if (!sources.has(name)) sources.set(name, new Set());
      const group = sources.get(name);
      const read = () => ref.type === 'document'
        ? original.getDocFromServer(ref)
        : original.getDocsFromServer(ref);
      group.add(read);
      return () => { group.delete(read); stop(); };
    };
    return scoped;
  }
  window.sgcuPullRefresh = { register, store };

  function actions(name) {
    if (document.querySelector('.page-view.active :is([data-assets-staff-main-tab="settings"],[data-meeting-staff-main-tab="settings"],[data-budget-staff-tab="meeting"]).is-active')) return [];
    const reads = (handlers.get(name) || []).filter(action => action.enabled()).map(action => action.read);
    const group = name === 'borrow-assets-staff' ? 'borrow-assets' :
      name === 'org-representative-approval-staff' ? 'staff-approval' : name;
    if (!(name === 'account-work' && reads.length)) reads.push(...(sources.get(group) || []));
    return reads;
  }
  function supported(name) {
    return handlers.has(name) || sources.has(name) ||
      ['account-work','borrow-assets','borrow-assets-staff','budget-approval-request','budget-approval-staff',
       'meeting-room-booking','meeting-room-staff','staff-approval','org-representative-approval-staff'].includes(name);
  }
  function sync() {
    gesture = null;
    collapse();
    document.documentElement.classList.toggle('has-pull-refresh', supported(page()));
  }
  window.addEventListener('sgcu:page-active', sync);
  window.addEventListener('load', sync);
  function collapse() {
    clearTimeout(timer);
    hint.style.removeProperty('height');
    delete hint.dataset.state;
    label.textContent = '';
  }
  function show(message, state, height) {
    clearTimeout(timer);
    if (label.textContent !== message) label.textContent = message;
    hint.dataset.state = state;
    hint.style.height = height + 'px';
  }
  function blocked() {
    const root = document.querySelector('.page-view.active') || document.body;
    if (Array.from(document.querySelectorAll('dialog[open],.modal.show,[role="dialog"][aria-modal="true"]:not([aria-hidden="true"]):not(dialog)')).some(visible)) return true;
    return Array.from(root.querySelectorAll('form')).some(form => visible(form) && dirtyForms.has(form));
  }
  document.addEventListener('input', event => {
    const form = event.target.form;
    if (form && !form.matches('[role="search"],#work-history-form,.borrow-request-form:not(#budgetApprovalForm),#meetingRoomBookingForm')) dirtyForms.add(form);
  });
  document.addEventListener('reset', event => dirtyForms.delete(event.target));
  const atTop = () => window.scrollY <= 0 && !(document.querySelector("main.main")?.scrollTop > 0);
  function nested(target) {
    if (target.closest('input,textarea,select,button,a,table,iframe,[contenteditable="true"],[role="dialog"]')) return true;
    for (let el = target; el && el !== document.body; el = el.parentElement) {
      if (el.matches('main.main')) return el.scrollTop > 0;
      if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
    }
    return false;
  }
  function cancel() { gesture = null; if (!running) collapse(); }
  document.addEventListener('touchstart', event => {
    if (gesture) cancel();
    const name = page();
    if (running || event.touches.length !== 1 || !atTop() || !supported(name) ||
        !actions(name).length || nested(event.target) || blocked()) return;
    const { clientX, clientY } = event.touches[0];
    gesture = { name, clientX, clientY, ready: false };
  }, { passive: true });
  document.addEventListener('touchmove', event => {
    if (!gesture) return;
    const touch = event.touches[0];
    const y = touch.clientY - gesture.clientY;
    if (event.touches.length !== 1 || !atTop() || y < 0 || Math.abs(touch.clientX - gesture.clientX) > Math.max(8,y)) return cancel();
    if (y < 4) { gesture.ready = false; collapse(); return; }
    if (!event.cancelable) return cancel();
    event.preventDefault();
    gesture.ready = y >= releaseDistance;
    const distance = Math.min(y, releaseDistance) * 0.75 + Math.min(Math.max(y - releaseDistance, 0) * 0.2, 28);
    show(gesture.ready ? 'ปล่อยเพื่ออัปเดต' : 'ดึงลงเพื่ออัปเดต', gesture.ready ? 'ready' : 'pull', distance);
  }, { passive: false });
  document.addEventListener('touchcancel', cancel);
  document.addEventListener('touchend', async () => {
    if (!gesture) return;
    const { name, ready } = gesture;
    gesture = null;
    const reads = actions(name);
    if (!ready || page() !== name || blocked() || !reads.length) return cancel();
    running = true;
    show('กำลังอัปเดต…', 'loading', 42);
    try {
      const results = await Promise.allSettled(reads.map(read => Promise.resolve().then(read)));
      if (page() === name && hint.dataset.state === 'loading') {
        const failed = results.some(result => result.status === 'rejected');
        show(failed ? 'อัปเดตไม่สำเร็จ' : 'อัปเดตแล้ว', failed ? 'error' : 'done', 42);
      }
    } finally {
      running = false;
      timer = setTimeout(collapse, 1000);
    }
  }, { passive: true });
  sync();
})();
