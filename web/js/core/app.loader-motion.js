/* Dissolve into the finished logo when startup data is ready. */
(() => {
  const completions = new WeakMap();
  window.finishAppLoaderMotion = loader => {
    if (!loader) return Promise.resolve();
    if (completions.has(loader)) return completions.get(loader);
    const task = (async () => {
      loader.classList.add('is-finishing');
      let timeout;
      const fades = [];
      let running, settled, brands = [];
      try {
        running = loader.querySelector('#trial-running');
        settled = loader.querySelector('#trial-settled');
        brands = [...loader.querySelectorAll('.app-loader-title,.app-loader-version')];
        const roots = [loader.querySelector('#appLoaderLogo'), ...brands].filter(Boolean);
        const animations = roots.flatMap(el => el.getAnimations?.({subtree:true}) || []);
        const dark = document.documentElement.dataset.theme === 'dark';
        const logoDone = dark
          ? Number(getComputedStyle(loader.querySelector('.trial-dark-finished')).opacity) >= .999
          : animations.filter(a => Number.isFinite(a.effect?.getComputedTiming().endTime)).every(a => a.playState === 'finished');
        const brandsDone = brands.every(el => Number(getComputedStyle(el).opacity) >= .999);
        const instant = document.hidden || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || (logoDone && brandsDone);

        if (instant || !running?.animate || !settled?.animate) return;
        const lightDrawing = !dark && !logoDone;
        if (lightDrawing) {
          loader.classList.add('is-finishing-light-drawing');
        } else {
          animations.forEach(a => { if (a.playState === 'running') a.pause(); });
        }
        const duration = lightDrawing ? 720 : 420;
        const options = {duration, easing:'ease-in-out', fill:'forwards'};
        fades.push(running.animate([{opacity:1}, {opacity:0}], options));
        fades.push(settled.animate([{opacity:0}, {opacity:1}], options));
        for (const el of brands) {
          const style = getComputedStyle(el);
          fades.push(el.animate([
            {opacity:style.opacity, transform:style.transform},
            {opacity:1, transform:'translateY(0px)'}
          ], options));
        }
        await Promise.race([
          Promise.allSettled(fades.map(a => a.finished)),
          new Promise(resolve => { timeout = window.setTimeout(resolve, duration + 180); })
        ]);
      } catch {
        // Unsupported animation APIs must never block entry to the ready site.
      } finally {
        window.clearTimeout(timeout);
        fades.forEach(a => { try { a.finish(); } catch {} });
        if (running) running.style.opacity = '0';
        if (settled) settled.style.opacity = '1';
        brands.forEach(el => {
          el.getAnimations?.().forEach(a => a.cancel());
          el.style.opacity = '1';
        });
      }
    })();
    completions.set(loader, task);
    return task;
  };
})();
