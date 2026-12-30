(() => {
  const scene = document.querySelector('.login-profile-fog');
  const footer = scene?.closest('.login-profile-footer');
  const form = document.getElementById('loginProfileForm');
  const actions = footer?.querySelector('.login-profile-actions');
  const links = footer?.querySelector('.login-profile-help-links');
  if (!scene || !footer || !form || !actions || !links) return;

  const desktop = matchMedia('(min-width:901px)');
  const reset = () => scene.classList.remove('is-hovered');
  let frame = 0;
  function fit() {
    frame = 0;
    const bounds = footer.getBoundingClientRect();
    const top = actions.getBoundingClientRect().bottom - bounds.top;
    const height = links.getBoundingClientRect().top - bounds.top - top;
    scene.hidden = !desktop.matches || !bounds.width || height < 80 || scene.hasAttribute('data-disabled');
    scene.style.top = `${top}px`;
    scene.style.height = `${Math.max(0, height)}px`;
    reset();
  }
  function scheduleFit() {
    if (!frame) frame = requestAnimationFrame(fit);
  }
  const resize = new ResizeObserver(scheduleFit);
  for (const node of [footer, actions, links, form]) resize.observe(node);
  // The comparison preview can disable this decoration without altering the layout.
  new MutationObserver(scheduleFit).observe(scene, {attributes:true, attributeFilter:['data-disabled']});
  desktop.addEventListener('change', scheduleFit);
  window.addEventListener('resize', scheduleFit);

  footer.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || scene.hidden || scene.hasAttribute('data-disabled') ||
        document.body.classList.contains('has-modal') || form.querySelector('input:focus,select:focus,textarea:focus')) {
      reset();
      return;
    }
    const bounds = scene.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    if (x < 0 || y < 0 || x > bounds.width || y > bounds.height) {
      reset();
      return;
    }
    scene.style.setProperty('--fog-x', `${x}px`);
    scene.style.setProperty('--fog-y', `${y}px`);
    scene.classList.add('is-hovered');
  });
  footer.addEventListener('pointerleave', reset);
  footer.addEventListener('pointercancel', reset);
  form.addEventListener('focusin', reset);
  window.addEventListener('blur', reset);
  document.addEventListener('visibilitychange', reset);
  new MutationObserver(reset).observe(document.body, {attributes:true, attributeFilter:['class']});
  scheduleFit();
})();
