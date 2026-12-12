import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync('web/js/features/booking/app.meeting-room-staff.js', 'utf8');
const renderSource = source.slice(source.indexOf('  const renderStaffCalendar ='), source.indexOf('\n  const render = () =>'));
const panel = { innerHTML: '', classList: { add() {}, remove() {} }, closest: () => ({ classList: { add() {}, remove() {} } }) };
const context = vm.createContext({
  Intl, Date, staffCalendarPanel: panel, staffCalendarTitle: {}, staffCalendarDateJumpEl: {},
  calendarCursor: new Date(2026, 11, 12), staffCalendarDisplayMode: 'week',
  isMobileStaffCalendar: () => false, getCalendarMonthState: d => ({year:d.getFullYear(), month:d.getMonth(), firstDay:new Date(d.getFullYear(),d.getMonth(),1)}),
  rooms: [{ id: 'r1', name: 'A' }, { id: 'r2', name: 'B' }], historyRoomFilter: 'all',
  toDateKey: d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,
  getHolidayName: () => '', getMeetingCalendarMaxEvents: () => 3,
  normalizeRoomDisplay: (id, name) => name, escapeText: String, formatLongDate: String,
  renderListEmptyState: () => 'empty', MONTH_NAMES_TH: Array(12).fill("เดือน"), calendarStatusClass: () => "approved", formatRequesterDisplay: () => "ผู้ขอ"
});
vm.runInContext(`${renderSource} globalThis.render = renderStaffCalendar;`, context);
const rows = [
 { roomId: 'r1', date: '2026-12-12', startTime: '09:00', endTime: '11:30' },
 { roomId: 'r1', date: '2026-12-12', startTime: '10:00', endTime: '12:00' }
];
context.render(rows);
assert.match(panel.innerHTML, /09:00–11:30/);
assert.doesNotMatch(panel.innerHTML, /meeting-heatmap-cell/);
assert.equal((panel.innerHTML.match(/data-room-id=/g)||[]).length, 14);
context.historyRoomFilter = 'A'; context.render(rows);
assert.equal((panel.innerHTML.match(/data-room-id=/g)||[]).length, 7);
context.isMobileStaffCalendar = () => true; context.render(rows);
assert.equal((panel.innerHTML.match(/data-room-id=/g)||[]).length, 1);
const filterSource = source.slice(source.indexOf('  const bookingMatchesFilters ='), source.indexOf('  const getDisplayRowsForActiveTab ='));
const filters = vm.createContext({statusFiltersByTab:{requests:'pending'},activeTab:'requests', historyStartDateFilter:'2026-12-10',historyEndDateFilter:'2026-12-15',historyRoomFilter:'A',historySearchQuery:'meeting',normalizeRoomDisplay:(_,name)=>name,buildSearchText:b=>b.purpose});
vm.runInContext(`${filterSource}\nglobalThis.matches = bookingMatchesFilters;`, filters);
const booking = {status:'pending',date:'2026-12-12',roomName:'A',purpose:'meeting'};
assert.equal(filters.matches(booking),true);
for (const change of [{status:'approved'},{date:'2026-12-09'},{date:'2026-12-16'},{roomName:'B'},{purpose:'other'}]) assert.equal(filters.matches({...booking,...change}), false);
assert.match(source, /const getCalendarRows = \(source\) => sortBookingRows\(source\).filter\(bookingMatchesFilters\)/);
console.log('Staff calendar: comparison slots, mobile day view and shared filters passed.');
