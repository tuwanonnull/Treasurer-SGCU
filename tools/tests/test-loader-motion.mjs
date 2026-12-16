import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../../web/js/core/app.loader-motion.js', import.meta.url), 'utf8');
function animation(end, currentTime = 0, playState = 'running') {
  let resolve;
  return {
    currentTime, playState, playbackRate: 1, finishes: 0,
    effect: { getComputedTiming: () => ({ endTime: end }) },
    finished: new Promise(done => { resolve = done; }),
    updatePlaybackRate(rate) { this.playbackRate = rate; },
    play() { this.playState = 'running'; },
    cancel() { this.playState = 'idle'; resolve(); },
    finish() { this.finishes++; this.currentTime = end; this.playState = 'finished'; resolve(); }
  };
}
function setup(animations, { reduce = false, hidden = false, unsupported = false } = {}) {
  const timers = new Map();
  const loader = { classList: { add() {} }, querySelectorAll: () => [unsupported ? {} : { getAnimations: () => animations }] };
  const window = {
    matchMedia: () => ({ matches: reduce }),
    setTimeout(fn, delay) { timers.set(1, { fn, delay }); return 1; },
    clearTimeout(id) { timers.delete(id); }
  };
  vm.runInNewContext(source, { window, document: { hidden } });
  return { loader, timers, finish: () => window.finishAppLoaderMotion(loader) };
}

test('ready data accelerates the remaining reveal with one shared rate and stops the waiting light', async () => {
  const line = animation(4900, 1000), title = animation(5550, 1000), light = animation(Infinity);
  const { finish, timers } = setup([line, title, light]);
  const ready = finish();
  assert.equal(finish(), ready, 'Repeated readiness must not restart or duplicate the completion');
  assert.equal(line.playbackRate, 4550 / 450);
  assert.equal(title.playbackRate, line.playbackRate);
  assert.equal(line.currentTime, 1000, 'Accelerate from the current frame');
  assert.equal(light.playState, 'idle');
  assert.equal(timers.get(1).delay, 600);
  line.finish(); title.finish();
  await ready;
  assert.equal(timers.size, 0);
});

test('a stalled browser animation cannot block entry beyond the fallback budget', async () => {
  const line = animation(4900);
  const { finish, timers } = setup([line]);
  const ready = finish();
  timers.get(1).fn();
  await ready;
  assert.equal(line.currentTime, 4900);
  assert.equal(line.playState, 'finished');
  assert.equal(timers.size, 0);
});

test('reduced motion and background tabs settle immediately without a timer', async () => {
  for (const options of [{ reduce: true }, { hidden: true }]) {
    const line = animation(4900);
    const { finish, timers } = setup([line], options);
    await finish();
    assert.equal(line.currentTime, 4900);
    assert.equal(timers.size, 0);
  }
});

test('completed or unsupported animations do not introduce a new wait', async () => {
  const line = animation(4900, 4900, 'finished');
  const completed = setup([line]);
  await completed.finish();
  assert.equal(line.finishes, 0);
  assert.equal(completed.timers.size, 0);
  const unsupported = setup([], { unsupported: true });
  await unsupported.finish();
  assert.equal(unsupported.timers.size, 0);
});

test('a near-complete reveal is never slowed down', async () => {
  const line = animation(4900, 4850);
  const { finish } = setup([line]);
  const ready = finish();
  assert.equal(line.playbackRate, 1);
  line.finish(); await ready;
});
