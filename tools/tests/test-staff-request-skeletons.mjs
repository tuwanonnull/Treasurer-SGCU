import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const meeting = fs.readFileSync('web/js/features/booking/app.meeting-room-staff.js', 'utf8');
const start = meeting.indexOf('  const render = () => {');
const end = meeting.indexOf('    hasRenderedOnce = true;', start);
const context = vm.createContext({
  activeTab: 'requests', historyLoading: false, requestsHaveLoaded: false,
  bookingsLoadFailed: false, requestSkeletonHtml: '<tr>loading</tr>',
  allTableBody: { innerHTML: '' }
});
vm.runInContext(meeting.slice(start, end) + 'return "render data"; }; globalThis.render = render;', context);
context.render();
assert.equal(context.allTableBody.innerHTML, '<tr>loading</tr>', 'Room/catalog callbacks must not show an empty request list before its snapshot');
context.requestsHaveLoaded = true;
assert.equal(context.render(), 'render data', 'An empty successful snapshot must proceed to the empty state');
context.requestsHaveLoaded = false;
context.bookingsLoadFailed = true;
context.allTableBody.innerHTML = 'connection error';
context.render();
assert.equal(context.allTableBody.innerHTML, 'connection error', 'Background renders must preserve a load error');
context.activeTab = 'history';
context.historyLoading = true;
context.render();
assert.equal(context.allTableBody.innerHTML, '<tr>loading</tr>');
context.historyLoading = false;
assert.equal(context.render(), 'render data', 'History success/error must stop its skeleton');

const lists = fs.readFileSync('web/js/features/borrow/app.borrow-assets.parts/request-lists.js.inc', 'utf8');
for (const [name, mode, boundary] of [
  ['renderStaffQueue', 'queue', '    setStaffRequestPanelMeta();'],
  ['renderStaffHistory', 'history', '    const totalHistoryList =']
]) {
  const offset = lists.indexOf(`  const ${name} = () => {`);
  const prefix = lists.slice(offset, lists.indexOf(boundary, offset));
  const ctx = vm.createContext({ staffQueueTableBody: { innerHTML: '' }, myRequestsLoadState: 'loading',
    staffRequestTabMode: mode, staffRequestSkeletonHtml: 'native cards', renderStaffRequestPager() {} });
  vm.runInContext(prefix + `return "render data"; }; globalThis.render = ${name};`, ctx);
  ctx.render();
  assert.equal(ctx.staffQueueTableBody.innerHTML, 'native cards');
  for (const state of ['loaded', 'error', 'idle']) {
    ctx.myRequestsLoadState = state;
    assert.equal(ctx.render(), 'render data', `${mode}: ${state} must not leave a skeleton`);
  }
}
for (const page of ['meeting-room-staff', 'borrow-assets-staff']) {
  const html = fs.readFileSync(`web/partials/${page}.html`, 'utf8');
  assert.equal((html.match(/class="staff-request-skeleton-row/g) || []).length, 3, 'Skeleton must exist before feature scripts load');
  assert.match(html, /role="status">กำลังโหลดรายการคำขอ/);
}
console.log('Staff request skeletons: initial shell, pending snapshots, empty results, history, and error recovery passed.');
