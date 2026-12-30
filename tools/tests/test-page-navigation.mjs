import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source = fs.readFileSync('web/js/core/app.init.js', 'utf8');
const profileStatus = {textContent: ''};
const profileContext = vm.createContext({
  window: {sgcuLoginProfileState: {isAuthenticated:true, isComplete:false, isLoading:true}},
  isUserAuthenticated: true, profileGateExemptPages: new Set(['login']),
  document: {getElementById: () => profileStatus}
});
vm.runInContext(source.slice(source.indexOf('  const getLoginProfileGateState ='), source.indexOf('  const isElementVisible =')), profileContext);
assert.equal(vm.runInContext('shouldBlockForIncompleteLoginProfile("about")', profileContext), false, 'Pending profiles must not trigger the incomplete-profile gate');
profileContext.window.sgcuLoginProfileState.isLoading = false;
assert.equal(vm.runInContext('shouldBlockForIncompleteLoginProfile("about")', profileContext), true);
profileContext.window.sgcuLoginProfileState.isComplete = true;
vm.runInContext('showLoginProfileGateMessage()', profileContext);
assert.equal(profileStatus.textContent, '', 'A delayed navigation callback must not restore a warning after profile completion');
const routing = source.slice(source.indexOf('  let navigationRequest ='), source.indexOf('  // คลิกเมนูด้านบน'));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
function element(page) {
  const classes = new Set(page === 'about' ? ['active'] : []);
  const attributes = new Map();
  const children = new Map();
  return {
    children,
    dataset: { page }, inert: false,
    classList: {
      contains: value => classes.has(value),
      add: value => classes.add(value),
      remove: value => classes.delete(value),
      toggle: (value, enabled) => enabled ? classes.add(value) : classes.delete(value)
    },
    setAttribute: (key, value) => attributes.set(key, value),
    getAttribute: key => attributes.get(key) ?? null,
    removeAttribute: key => attributes.delete(key),
    appendChild(child) { children.set(child.className, child); child.remove = () => children.delete(child.className); },
    prepend(child) { this.appendChild(child); },
    querySelector(selector) { return children.get(selector.slice(1)) || null; },
    remove() {}, addEventListener() {}
  };
}
const pages = ['about', 'news', 'financial-docs', 'dashboard-staff'].map(element);
const loads = new Map();
const data = new Map();
const errors = [];
const nativeLoading = [];
const nativeNodes = new Map([
  ['newsList', { childElementCount: 0 }], ['newsListSkeleton', { style: {} }],
  ['downloadList', { childElementCount: 0 }], ['downloadSkeleton', { style: {} }]
]);
let motionRefreshes = 0;
const context = vm.createContext({
  markLoaderStep: null, hasLoaderUi: false,
  currentPage: 'about', pageViews: pages, navLinks: [], navLinksAll: [],
  document: { createElement: () => element(), body: { appendChild() {} }, getElementById: id => nativeNodes.get(id) || null },
  window: { dispatchEvent() {} },
  history: { replaceState: (_state, _title, hash) => { context.hash = hash; } },
  console: { error() {} },
  CustomEvent: class {}, requestAnimationFrame() {},
  shouldBlockForIncompleteLoginProfile: () => false,
  isNavPageVisible: () => true,
  consentRequiredPages: new Set(),
  ensurePageFeatureLoaded: page => loads.get(page)?.promise,
  clearLoadError() {}, recordLoadError: (...args) => errors.push(args),
  scrollPageToTop() {}, scheduleMobileBottomIndicatorSync() {}, refreshMotionForActivePage() { motionRefreshes++; },
  projectsLoaded: false, staffViewMode: "staff",
  setLoading: (...args) => nativeLoading.push(args),
  setActiveProjectStatusContext() {},
  runFeatureTask: page => data.get(page)?.promise,
});
vm.runInContext(routing, context);
const active = () => pages.find(page => page.classList.contains('active')).dataset.page;

loads.set('news', deferred());
const first = context.switchPage('news');
assert.equal(active(), 'news', 'The destination must open before its scripts finish');
assert.equal(context.hash, '#news', 'The URL must change immediately');
assert.equal(nativeNodes.get('newsListSkeleton').style.display, 'grid', 'Use the existing news skeleton');
assert.equal(pages[1].inert, true, 'Uninitialized controls must not accept input');
assert.equal(motionRefreshes, 1, 'Reveal animated page content before awaiting scripts');
assert.equal(pages[1].children.size, 0, 'Do not inject a generic skeleton');
assert.equal(pages[0].classList.contains('active'), false, 'The previous page must be hidden');
await context.switchPage('financial-docs');
loads.get('news').resolve();
await first;
assert.equal(active(), 'financial-docs', 'A slower earlier click must not replace the latest page');
assert.equal(context.hash, '#financial-docs');
assert.ok(pages.every(page => !page.inert));

loads.set('news', deferred());
const cancelled = context.switchPage('news');
await context.switchPage('financial-docs');
loads.get('news').reject(Error('obsolete request failed'));
await cancelled;
assert.equal(errors.length, 0, 'An obsolete request must not display an error');
assert.equal(active(), 'financial-docs');

loads.set('news', deferred());
const failed = context.switchPage('news');
loads.get('news').reject(Error('offline'));
await failed;
assert.equal(errors.length, 1);
assert.equal(active(), 'news', 'Failure stays on the requested destination');
assert.equal(pages[1].getAttribute('aria-busy'), null);
assert.ok(pages[1].children.has('page-route-error'), 'Failure offers an inline retry');
assert.equal(pages[1].inert, false);
assert.equal(nativeNodes.get('newsListSkeleton').style.display, 'none', 'The failed route must stop its pending skeleton');

loads.delete('news');
const startupSteps = [];
context.markLoaderStep = key => startupSteps.push(key);
data.set('news', deferred());
const slowData = context.switchPage('news');
await Promise.resolve();
assert.deepEqual(startupSteps, ['system'], 'Data stays pending while the news request is in flight');
assert.equal(context.currentPage, 'news', 'Route state must commit before page data finishes');
assert.equal(context.hash, '#news');
assert.equal(pages[1].inert, false, 'Native page controls become available after scripts initialize');
await context.switchPage('about');
data.get('news').resolve();
await slowData;
assert.deepEqual(startupSteps, ['system', 'system', 'data'], 'Only the active route can finish the data step');
context.markLoaderStep = null;
assert.equal(active(), 'about');
assert.equal(context.currentPage, 'about');
assert.equal(context.hash, '#about', 'Late data must not revert the URL');
data.delete('news');
await context.switchPage('news');
assert.equal(pages[1].children.has('page-route-error'), false, 'A successful retry clears the error');
assert.equal(pages[1].getAttribute('aria-busy'), null, 'Loading attributes are restored');
loads.set('dashboard-staff', deferred());
const dashboard = context.switchPage('dashboard-staff');
assert.equal(active(), 'dashboard-staff');
assert.deepEqual(nativeLoading.at(-1), [true, 'staff'], 'Activate the original dashboard skeleton before scripts load');
assert.equal(pages[3].children.size, 0, 'Keep the original dashboard layout');
loads.get('dashboard-staff').reject(Error('offline'));
await dashboard;
assert.deepEqual(nativeLoading.at(-1), [false, 'staff']);
loads.set('dashboard-staff', deferred());
const retryDashboard = context.switchPage('dashboard-staff');
assert.deepEqual(nativeLoading.at(-1), [true, 'staff']);
loads.get('dashboard-staff').resolve();
await retryDashboard;
context.projectsLoaded = true;
const callsBeforeRevisit = nativeLoading.length;
await context.switchPage('about');
await context.switchPage('dashboard-staff');
assert.equal(nativeLoading.length, callsBeforeRevisit, 'Do not cover cached dashboard data with a skeleton');
console.log('Navigation: native skeleton before scripts, immediate route, cached content, latest click, retry and slow data passed.');
