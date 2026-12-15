import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../../web/js/core/app.init.js', import.meta.url), 'utf8');
const block = source.slice(source.indexOf('  const loaderStepLabels ='), source.indexOf('  if (appAlertRetryEl)'));
function setup() {
  let timeout;
  const context = vm.createContext({
    appLoaderEl: {}, appLoaderPercentEl: {}, appLoaderBarEl: { style: {} },
    appLoaderDetailEl: {}, appLoaderStepEls: ['system', 'data', 'auth'].map(loaderStep => ({
      dataset: { loaderStep }, hidden: false, classList: { toggle() {} }
    })), appLoaderErrorTextEl: {},
    appLoaderErrorEl: { hidden: true }, updateLoaderProgress: null, markLoaderStep: null,
    window: { addEventListener() {}, setTimeout(callback) { timeout = callback; return 1; } }
  });
  vm.runInContext(block, context);
  return { context, run: (code) => vm.runInContext(code, context), timeout: () => timeout() };
}

test('home waits for both data and authentication, without regressing progress', async () => {
  const {context, run} = setup();
  run('configureLoaderForInitialPage("home"); markLoaderStep("system")');
  assert.equal(context.appLoaderPercentEl.textContent, '33');
  run('updateLoaderProgress("data", 0.9)');
  assert.equal(context.appLoaderPercentEl.textContent, '63');
  run('updateLoaderProgress("data", 0.1)');
  assert.equal(context.appLoaderPercentEl.textContent, '63');
  run('markLoaderStep("data")');
  assert.equal(context.appLoaderPercentEl.textContent, '66');
  let ready = false;
  run('loaderReadyPromise').then(() => { ready = true; });
  await Promise.resolve();
  assert.equal(ready, false);
  run('onInitialLoaderAuthState()');
  await run('loaderReadyPromise');
  assert.equal(context.appLoaderPercentEl.textContent, '100');
});

test('direct links show all three steps and preserve an early auth result', async () => {
  const {context, run} = setup();
  run('onInitialLoaderAuthState(); configureLoaderForInitialPage("about")');
  assert.equal(context.appLoaderPercentEl.textContent, '33');
  assert.equal(context.appLoaderStepEls.filter(el => !el.hidden).length, 3);
  run('markLoaderStep("system")');
  assert.equal(context.appLoaderPercentEl.textContent, '66');
  run('markLoaderStep("data")');
  await run('loaderReadyPromise');
  assert.equal(context.appLoaderPercentEl.textContent, '100');
});

test('slow loading offers retry without pretending to complete', () => {
  const {context, run, timeout} = setup();
  run('configureLoaderForInitialPage("home")');
  timeout();
  assert.equal(context.appLoaderErrorEl.hidden, false);
  assert.equal(context.appLoaderPercentEl.textContent, '0');
});
