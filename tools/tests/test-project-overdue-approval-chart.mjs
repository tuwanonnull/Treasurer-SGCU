import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = path => fs.readFileSync(new URL(`../../web/js/${path}`, import.meta.url), 'utf8');
const helpers = read('core/app.helpers.js');
const ui = read('features/project/app.project-ui.js');
const charts = read('features/project/app.charts.js');
const chart = { data: { datasets: Array.from({ length: 10 }, () => ({ data: [] })) }, update() {} };
const context = vm.createContext({
  budgetByMonthChart: chart,
  orgTypeSelect: { value: 'all' }, orgSelect: { value: 'all' },
  getChartOrgGroups: () => ['Group'], getOrgsByGroup: () => ['Org'],
  updateClosureXAxisMax() {}, resizeClosureChart() {}
});
vm.runInContext(`
  const RealDate = Date;
  Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : ['2026-12-04T17:01:00Z'])); }
  };
`, context);
vm.runInContext(helpers.slice(helpers.indexOf('function parseProjectDate'), helpers.indexOf('function getCloseDurationDays')), context);
vm.runInContext(ui.slice(ui.indexOf('function getPastUnapprovedProjects'), ui.indexOf('function buildPastUnapprovedAgeBuckets')), context);
vm.runInContext(charts.slice(charts.indexOf('function updateClosureStatusChart'), charts.indexOf('async function downloadClosureStatusChartPng')), context);
context.rows = [
  { lastWorkDate: '04/12/2569' }, // Yesterday in Bangkok, still today in UTC.
  { lastWorkDate: '05/12/2569' },
  { lastWorkDate: '06/12/2569' },
  { lastWorkDate: '' },
  { lastWorkDate: 'invalid' },
  { lastWorkDate: '04/12/2569', statusMain: 'ไม่อนุมัติโครงการ' },
  { lastWorkDate: '04/12/2569', statusMain: 'ยกเลิกโครงการ' },
  { lastWorkDate: '04/12/2569', statusClose: 'ไม่ส่งปิดโครงการ' },
  { lastWorkDate: '04/12/2569', statusMain: 'อนุมัติโครงการ', daysToDeadline: -1 }
].map(row => ({ orgGroup: 'Group', orgName: 'Org', statusMain: 'รอนายกลงนาม', ...row }));
const counts = () => chart.data.datasets.map(dataset => dataset.data[0]);
vm.runInContext('updateClosureStatusChart(rows)', context);
assert.deepEqual(counts(), [4, 1, 1, 0, 0, 1, 0, 0, 1, 1]);
assert.equal(counts().reduce((sum, count) => sum + count, 0), context.rows.length);
context.orgTypeSelect.value = 'Group';
vm.runInContext('updateClosureStatusChart(rows)', context);
assert.deepEqual(counts(), [4, 1, 1, 0, 0, 1, 0, 0, 1, 1]);
assert.equal(chart.data.labels[0], 'Org');
vm.runInContext('updateClosureStatusChart([])', context);
assert.ok(counts().every(count => count === 0));
console.log('Overdue approval chart: Bangkok date boundary, missing dates, terminal states, unique totals and organization filters passed.');
