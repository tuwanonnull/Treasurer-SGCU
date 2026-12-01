import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('web/js/features/borrow/app.borrow-assets.parts/notifications-and-export.js.inc', 'utf8');
const notices = [];
const context = vm.createContext({
  Map, hasStaffPermission: () => true,
  isStaffBorrowQueueItem: item => ['pending', 'approved', 'received'].includes(item.status) && !item.expired,
  getStaffBorrowNotificationKey: item => item.id,
  getStaffBorrowNotificationFingerprint: item => `${item.status}:${item.dueSoon}`,
  buildBorrowFollowupMeta: item => ({dueSoon: !!item.dueSoon, overdue: !!item.overdue}),
  previousStaffBorrowNotificationByKey: new Map(), hasStaffBorrowNotificationBaseline: false,
  STATUS_PENDING: 'pending', STATUS_APPROVED: 'approved', STATUS_RECEIVED: 'received',
  buildStaffBorrowNotificationBody: item => item.id,
  maybeSendStaffBorrowBrowserNotification: (...args) => notices.push(args),
  showBorrowRuntimeToastNotice() {},
  staffRequestTabMode: 'queue', staffBorrowNotificationStatusEl: {style: {}}
});
const setter = source.slice(source.indexOf('  const setStaffBorrowNotificationStatus ='), source.indexOf('  const maybeSendStaffBorrowBrowserNotification ='));
const functions = source.slice(source.indexOf('  const buildStaffBorrowNotificationMap ='), source.indexOf('  const getAssetsCsvText ='));
vm.runInContext(setter + functions + '\nglobalThis.sync = syncStaffBorrowNotifications; globalThis.setStatus = setStaffBorrowNotificationStatus;', context);
context.sync([]);
const history = ['returned', 'cancelled', 'rejected'].map(status => ({id: status, status}));
history.push({id:'expired-pending',status:'pending',expired:true});
context.sync(history);
assert.equal(notices.length, 0, 'Historical snapshots must not trigger reminders');
context.sync([...history, {id:'new',status:'pending'}, {id:'late',status:'received',dueSoon:true,overdue:true}]);
assert.equal(notices.length, 2, 'New actionable requests and overdue returns still notify');
context.sync([...history, {id:'new',status:'pending'}, {id:'late',status:'received',dueSoon:true,overdue:true}]);
assert.equal(notices.length, 2, 'Unchanged snapshots must not repeat notifications');
context.staffRequestTabMode = 'history';
context.setStatus('latest notice');
assert.equal(context.staffBorrowNotificationStatusEl.textContent, '');
assert.equal(context.staffBorrowNotificationStatusEl.hidden, true);
context.staffRequestTabMode = 'queue';
context.setStatus('new actionable request');
assert.equal(context.staffBorrowNotificationStatusEl.hidden, false);
console.log('Staff notifications: historical requests excluded, active reminders retained, duplicates suppressed, history banner hidden.');
