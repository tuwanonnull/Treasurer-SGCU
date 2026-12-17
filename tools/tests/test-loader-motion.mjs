import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../../web/js/core/app.loader-motion.js', import.meta.url), 'utf8');
function setup({ reduce = false, hidden = false, unsupported = false, completed = false, broken = false, dark = false } = {}) {
  const timers = new Map(), fades = [];
  const drawing = { playState: completed ? 'finished' : 'running', playbackRate: 1,
    effect: { getComputedTiming: () => ({ endTime: 4900 }) },
    pause() { this.playState = 'paused'; } };
  const node = (opacity) => ({
    style: {}, opacity, getAnimations: () => [],
    ...(!unsupported && { animate(frames, options) {
      if (broken) throw new Error('Animation unavailable');
      let resolve;
      const fade = { frames, options, finished: new Promise(done => { resolve = done; }), finish() { resolve(); } };
      fades.push(fade); return fade;
    } })
  });
  const running = node(1), settled = node(0), brand = node(completed ? 1 : 0);
  const logo = { getAnimations: () => [drawing] };
  const nodes = { '#trial-running': running, '#trial-settled': settled, '#appLoaderLogo': logo, '.trial-dark-finished': node(completed ? 1 : 0) };
  const loader = { classList: { add() {} }, querySelector: key => nodes[key], querySelectorAll: () => [brand] };
  const window = { matchMedia: () => ({ matches: reduce }),
    setTimeout(fn, delay) { timers.set(1, { fn, delay }); return 1; }, clearTimeout(id) { timers.delete(id); } };
  vm.runInNewContext(source, { window, document: { hidden, documentElement: { dataset: { theme: dark ? 'dark' : 'light' } } },
    getComputedStyle: el => ({ opacity: String(el.opacity), transform: 'none' }) });
  return { timers, fades, drawing, running, settled, brand, finish: () => window.finishAppLoaderMotion(loader) };
}

test('readiness dissolves from the current frame without accelerating and is idempotent', async () => {
  for (const dark of [false, true]) {
    const s = setup({ dark });
    const ready = s.finish();
    assert.equal(s.finish(), ready);
    assert.equal(s.drawing.playState, dark ? 'paused' : 'running');
    assert.equal(s.drawing.playbackRate, 1);
    assert.equal(s.fades.length, 3);
    assert.equal(s.fades[0].options.duration, dark ? 420 : 720);
    assert.equal(s.timers.get(1).delay, dark ? 600 : 900);
    s.fades.forEach(f => f.finish()); await ready;
    assert.equal(s.running.style.opacity, '0');
    assert.equal(s.settled.style.opacity, '1');
    assert.equal(s.brand.style.opacity, '1');
    assert.equal(s.timers.size, 0);
  }
});

test('stalled animations settle within the fallback budget', async () => {
  const s = setup(); const ready = s.finish();
  s.timers.get(1).fn(); await ready;
  assert.equal(s.settled.style.opacity, '1');
  assert.equal(s.timers.size, 0);
});

test('reduced motion, hidden tabs, completed reveals and unavailable APIs never delay entry', async () => {
  for (const options of [{ reduce: true }, { hidden: true }, { completed: true }, { unsupported: true }, { broken: true }]) {
    const s = setup(options); await s.finish();
    assert.equal(s.settled.style.opacity, '1');
    assert.equal(s.timers.size, 0);
  }
});

test('production and current preview share logo markup and completion code', () => {
  const partial = readFileSync(new URL('../../web/partials/app-loader-logo.html', import.meta.url), 'utf8').trim();
  const preview = readFileSync(new URL('../preview/logo-reveal/theme-trial.html', import.meta.url), 'utf8');
  assert.equal(preview.match(/<svg id="appLoaderLogo"[\s\S]*?<\/svg>/)[0], partial);
  assert.ok(preview.includes('src="../../../web/js/core/app.loader-motion.js"'));
});
