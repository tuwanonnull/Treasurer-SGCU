(() => {
  const scene = document.querySelector('.login-profile-fog');
  const footer = scene?.closest('.login-profile-footer');
  const form = document.getElementById('loginProfileForm');
  const actions = footer?.querySelector('.login-profile-actions');
  const links = footer?.querySelector('.login-profile-help-links');
  if (!scene || !footer || !form || !actions || !links) return;

  const waves = scene.querySelectorAll('.fog-incoming');
  const outgoing = scene.querySelector('.fog-outgoing');
  if (waves.length !== 2 || !outgoing) return;
  const pickOrigins = () => [0.16, 0.64].map(start => ({
    x: start + Math.random() * 0.20,
    y: 0.32 + Math.random() * 0.36
  }));
  function staggerWaves() {
    const laterWave = Math.random() < .5 ? 0 : 1;
    const delayPercent = 8 + Math.random() * 14;
    waves.forEach((wave, index) => {
      const start = index === laterWave ? delayPercent : 0;
      wave.style.setProperty('--fog-wave-start', start + '%');
      wave.style.setProperty('--fog-wave-end', (start + 75) + '%');
    });
  }
  staggerWaves();
  let origins = pickOrigins();
  function positionWaves() {
    const {width, height} = scene.getBoundingClientRect();
    if (!width || !height) return;
    const dx = (origins[1].x - origins[0].x) * width;
    const dy = (origins[1].y - origins[0].y) * height;
    // Equal-speed fronts touch halfway along the line between the drops.
    scene.style.setProperty('--fog-contact-radius', Math.hypot(dx, dy) / 2 + 'px');
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    const contactX = origins[0].x * width + dx / 2;
    const contactY = origins[0].y * height + dy / 2;
    outgoing.setAttribute('cx', contactX);
    outgoing.setAttribute('cy', contactY);
    outgoing.setAttribute('transform', `rotate(${angle} ${contactX} ${contactY})`);
    waves.forEach((wave, index) => {
      const x = origins[index].x * width;
      const y = origins[index].y * height;
      wave.setAttribute('cx', x);
      wave.setAttribute('cy', y);
    });
  }
  waves[0].addEventListener('animationiteration', event => {
    if (event.animationName === 'profile-fog-pass') staggerWaves();
    origins = pickOrigins();
    positionWaves();
  });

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
    positionWaves();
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
