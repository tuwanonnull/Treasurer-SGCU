import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync('web/js/features/project/app.sorting-auth.js', 'utf8');
const status = {textContent:'', dataset:{}, style:{}};
const timers = new Map();
let timerId = 0;
const context = vm.createContext({
  loginProfileStatusEl:status,
  setTimeout(fn, ms) { timers.set(++timerId, {fn, ms}); return timerId; },
  clearTimeout(id) { timers.delete(id); },
  normalizeAccountEmail:email=>email,
  isLoginProfileComplete:profile=>profile.complete,
  setFirstLoginPromptVisible() {},
  window:{dispatchEvent() {}},
  CustomEvent:class { constructor(name, options) { this.detail = options.detail; } }
});
for (const name of ['setLoginProfileStatus', 'markLoginProfileDirty', 'publishLoginProfileState']) {
  const start = source.indexOf(`  function ${name}(`);
  assert.ok(start >= 0);
  vm.runInContext(source.slice(start, source.indexOf('\n  }', start) + 4), context);
}
const set = context.setLoginProfileStatus;
const publish = (complete, isLoading=false) => context.publishLoginProfileState({email:'user@example.com'}, {complete}, {isLoading});
const expire = () => { const pending = [...timers.values()]; timers.clear(); pending.forEach(({fn})=>fn()); };

publish(true);
assert.equal(status.textContent, '', 'loaded complete profiles stay quiet');
publish(false, true);
assert.equal(status.dataset.kind, 'loading');
publish(false);
assert.match(status.textContent, /กรุณากรอกและบันทึก/);
publish(true);
assert.equal(status.textContent, '', 'load guidance clears once complete');

set('saved', '#047857', {kind:'success', autoHideMs:4000});
assert.equal([...timers.values()][0].ms, 4000);
publish(true);
assert.equal(status.textContent, 'saved', 'background refresh preserves success until timeout');
expire();
assert.equal(status.textContent, '');

set('saved', '#047857', {kind:'success', autoHideMs:4000});
set('unsaved edits', '#6b7280', {kind:'dirty'});
assert.equal(timers.size, 0, 'editing cancels the success timer');
publish(true);
expire();
assert.equal(status.textContent, 'unsaved edits');

set('remote save failed', '#b45309');
const previousRevision = status.editRevision || 0;
context.markLoginProfileDirty();
assert.equal(status.editRevision, previousRevision + 1);
publish(true);
publish(false, true);
expire();
assert.equal(status.textContent, 'remote save failed', 'remote failure survives refresh and time');
set('saved', '#047857', {kind:'success', autoHideMs:4000});
expire();
assert.equal(status.textContent, '', 'successful retry clears the warning');

set('saved', '#047857', {kind:'success', autoHideMs:4000});
status.textContent = 'external validation message';
status.dataset.kind = 'notice';
expire();
assert.equal(status.textContent, 'external validation message', 'timer cannot erase newer validation');
set('saved', '#047857', {kind:'success', autoHideMs:4000});
set('');
assert.equal(timers.size, 0, 'logout cancels timers');
let finishExit, cancelled = 0;
status.getBoundingClientRect = () => ({height:18});
status.animate = (frames, options) => {
  assert.equal(frames.at(-1).height, '0px');
  assert.equal(options.duration, 260);
  return {finished:new Promise(resolve=>{finishExit=resolve;}),cancel(){cancelled++;}};
};
set('saved', '#047857', {kind:'success', autoHideMs:4000});
expire();
assert.equal(status.textContent, 'saved', 'keep text until exit animation finishes');
finishExit();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(status.textContent, '');
set('saved', '#047857', {kind:'success', autoHideMs:4000});
expire();
const staleExit = finishExit;
context.markLoginProfileDirty();
staleExit();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(status.dataset.kind, 'dirty', 'editing during fade cancels stale cleanup');
assert.ok(cancelled >= 2);
context.window.matchMedia = () => ({matches:true});
set('saved', '#047857', {kind:'success', autoHideMs:4000});
expire();
assert.equal(status.textContent, '', 'reduced motion clears without animation');
console.log('Profile status: loading completion, timed success, unsaved edits, persistent warnings and timer cancellation passed.');
