/* Finish the existing reveal quickly once startup data is ready. */
(() => {
  const finishes = new WeakMap();
  window.finishAppLoaderMotion = (loader) => {
    if (!loader) return Promise.resolve();
    if (finishes.has(loader)) return finishes.get(loader);
    const completion = (async () => {
      loader.classList.add("is-finishing");
      let timer;
      const finite = [];
      try {
        const roots = loader.querySelectorAll("#appLoaderLogo, .app-loader-title, .app-loader-version");
        const animations = new Set(Array.from(roots).flatMap(root => root.getAnimations?.({ subtree: true }) || []));
        for (const animation of animations) {
          const end = animation.effect?.getComputedTiming().endTime;
          if (!Number.isFinite(end)) {
            animation.cancel();
          } else if (animation.playState !== "finished" && animation.playState !== "idle") {
            finite.push({ animation, remaining: Math.max(0, end - Number(animation.currentTime || 0)) });
          }
        }
        if (!finite.length || document.hidden || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
        // One shared rate preserves the drawing order and never slows a near-complete reveal.
        const rate = Math.max(1, ...finite.map(item => item.remaining / 450));
        for (const { animation } of finite) {
          if (animation.updatePlaybackRate) animation.updatePlaybackRate(rate);
          else animation.playbackRate = rate;
          if (animation.playState === "paused") animation.play();
        }
        await Promise.race([
          Promise.allSettled(finite.map(({ animation }) => animation.finished)),
          new Promise(resolve => { timer = window.setTimeout(resolve, 600); })
        ]);
      } catch {
        // A missing animation API must never block access to the ready website.
      } finally {
        window.clearTimeout(timer);
        for (const { animation } of finite) {
          try { animation.finish(); } catch { /* Already cancelled or detached. */ }
        }
      }
    })();
    finishes.set(loader, completion);
    return completion;
  };
})();
