// Selection belongs to each feature. Follow its committed state, including keyboard
// changes and mobile controls which delegate to a hidden desktop tab.
(() => {
  const groups = [
    '.tabs:not(.project-live-section-nav)', '.budget-tab-labels',
    '.handover-global-toc-group', '.home-scope-pills', '.org-term-dots',
    '.receipt-live-switch', '.project-document-types', '.borrow-mode-options', '.work-project-type-options',
    '.account-mobile-subnav', '.system-admin-mobile-nav', '.mobile-org-action-bar',
    ...['project', 'dashboard', 'meeting', 'budget', 'borrow'].map(name => '.mobile-' + name + '-action-bar')
  ].join(',');
  const bindings = new Map();
  function bind(group) {
    if (bindings.has(group)) return;
    let controls = [];
    let previous;
    function sync() {
      const active = controls.find(control =>
        control.matches('.is-active, .active, [aria-selected="true"], [aria-pressed="true"]') ||
        (control.tagName === 'LABEL' && control.control?.checked)
      );
      if (active !== previous) {
        previous?.removeAttribute('data-pill-selected');
        active?.setAttribute('data-pill-selected', '');
        previous = active;
      }
      if (!active?.offsetWidth) {
        group.removeAttribute('data-view-pill');
        return;
      }
      if (getComputedStyle(group).position === 'static') group.setAttribute('data-pill-relative', '');
      group.setAttribute('data-view-pill', '');
      const geometry = [active.offsetLeft, active.offsetTop, active.offsetWidth, active.offsetHeight];
      ['x','y','width','height'].forEach((name, i) => {
        group.style.setProperty('--view-pill-' + name, geometry[i] + 'px');
      });
      group.style.setProperty('--view-pill-radius', getComputedStyle(active).borderTopLeftRadius);
    }
    const resize = new ResizeObserver(sync);
    function observeControls() {
      resize.disconnect();
      controls = [...group.children].filter(el => el.matches('button,label') && el.id !== 'work-mobile-filters');
      resize.observe(group);
      controls.forEach(el => resize.observe(el));
      sync();
    }
    const mutations = new MutationObserver(records => {
      if (records.some(record => record.type === 'childList' && record.target === group)) observeControls();
      else sync();
    });
    mutations.observe(group, {childList:true, subtree:true, attributes:true, attributeFilter:['aria-pressed','aria-selected','class','hidden']});
    bindings.set(group, {sync, disconnect() { resize.disconnect(); mutations.disconnect(); }});
    observeControls();
  }
  function discover(node) {
    if (node.nodeType !== 1) return;
    if (node.matches(groups)) bind(node);
    if (node.childElementCount) node.querySelectorAll(groups).forEach(bind);
  }
  discover(document.body);
  new MutationObserver(records => {
    for (const record of records) record.addedNodes.forEach(discover);
    for (const [group, binding] of bindings) {
      if (!group.isConnected) { binding.disconnect(); bindings.delete(group); }
    }
  }).observe(document.body, {childList:true, subtree:true});
  document.addEventListener('change', event => {
    if (!event.target.matches('input[type="radio"]')) return;
    const label = event.target.labels?.[0];
    bindings.get(label?.closest(groups))?.sync();
  });
})();

// Keep the chosen entry selected while the viewport passes intermediate headings.
const sectionNavigation = (() => {
  let frame = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function cancel() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function go(target, clearance) {
    cancel();
    const start = window.scrollY;
    const max = Math.max(0, document.scrollingElement.scrollHeight - window.innerHeight);
    const end = Math.min(max, Math.max(0, start + target.getBoundingClientRect().top - clearance));
    const distance = end - start;
    const duration = Math.min(460, 200 + Math.abs(distance) * 0.08);
    const started = performance.now();
    function step(now) {
      const t = reduced.matches ? 1 : Math.min(1, Math.max(0, now - started) / duration);
      const progress = 1 - (1 - t) ** 3;
      window.scrollTo({ top: start + distance * progress, behavior: 'instant' });
      frame = requestAnimationFrame(t === 1 ? cancel : step);
    }
    step(started);
  }
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'resize', 'sgcu:page-active']) {
    window.addEventListener(type, cancel, { passive: true });
  }
  window.addEventListener('keydown', event => {
    if (['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)) cancel();
  });
  return { go, get moving() { return Boolean(frame); } };
})();
