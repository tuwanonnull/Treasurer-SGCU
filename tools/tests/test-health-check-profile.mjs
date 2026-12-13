import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source = await fs.readFile(new URL('../../web/js/features/staff/app.health-check.js', import.meta.url), 'utf8');
const layoutSource = await fs.readFile(new URL('../../web/js/core/app.content-layout.js', import.meta.url), 'utf8');
async function check(profile, { admin = false, legacy = false, config = {}, withLayout = false, getDocs = async () => ({ size: 0 }), getDoc, onReport, allRows = false } = {}) {
  const window = {
    SGCU_APP_CONFIG: config,
    sgcuSetHealthCheckCount: onReport,
    setTimeout, clearTimeout, addEventListener() {},
    sgcuAuth: { auth: { currentUser: { email: 'staff@example.com' } } },
    sgcuSystemAdminAccess: { isAdmin: () => admin, isLegacyHead: () => legacy },
    sgcuFirestore: {
      db: {}, doc: () => ({}), collection: (_db, path) => path,
      getDoc: getDoc || (async () => ({ exists: () => true, data: () => profile })),
      getDocs
    }
  };
  const context = vm.createContext({ window, SGCU_APP_CONFIG: config, document: { getElementById: () => null, querySelector: () => null }, navigator: {} });
  if (withLayout) vm.runInContext(layoutSource, context);
  vm.runInContext(source, context);
  await window.sgcuHealthCheck.run();
  const rows = window.sgcuHealthCheck.getRows();
  return allRows ? rows : rows.find(row => row.name === 'สิทธิ์ staff profile');
}
for (const access of [{ admin: true }, { legacy: true }]) {
  const result = await check({ status: 'active' }, access);
  assert.equal(result.status, 'ok');
  assert.match(result.detail, /systemAccess=/);
}
assert.equal((await check({ status: 'active' })).status, 'warn');
assert.equal((await check({ status: 'disabled' }, { admin: true })).status, 'warn');
// Missing position codes must not become head-staff code 00 and hide missing page access.
const ordinary = await check({ status: 'active', role: 'staff' });
assert.equal(ordinary.status, 'warn');
assert.match(ordinary.action, /allowedPages/);
assert.equal((await check({ role: 'staff', allowedPages: ['dashboard-staff'] })).status, 'ok');
assert.equal((await check({ positionCodeYY: '00' })).status, 'ok');
console.log('Health check profile: system access, ordinary staff and inactive profiles passed.');

// Simulate a cutover: old content collections are denied, while active paths are readable.
for (const withLayout of [false, true]) {
  for (const grouped of [false, true]) {
    const collections = { newsItems: 'customNews', downloadDocuments: 'customDocuments' };
    const expected = withLayout && grouped
      ? ['content/main/news', 'content/main/documents']
      : Object.values(collections);
    const rows = await check({}, {
      withLayout, allRows: true,
      config: { firestore: { contentLayout: grouped ? 'grouped-v1' : 'legacy', collections } },
      getDocs: async (path) => {
        if ([...Object.values(collections), 'newsItems', 'downloadDocuments', 'content/main/news', 'content/main/documents'].includes(path) && !expected.includes(path)) {
          throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
        }
        return { size: 1 };
      }
    });
    for (const [index, name] of ['ข่าวสาร', 'เอกสารการเงิน'].entries()) {
      const row = rows.find(item => item.name === name);
      assert.equal(row.status, 'ok');
      assert.ok(row.detail.includes(expected[index]));
    }
  }
}
console.log('Health check content: grouped paths, legacy paths and missing layout helper passed.');

for (const code of ['permission-denied', 'firestore/permission-denied', 'unavailable']) {
  let report;
  const fail = async () => { throw Object.assign(new Error('Read failed'), { code }); };
  const rows = await check({}, { getDocs: fail, getDoc: fail, allRows: true, onReport: (...args) => { report = args; } });
  for (const name of ['ข่าวสาร', 'เอกสารการเงิน', 'appSettings/global', 'สิทธิ์ staff profile']) {
    const row = rows.find(item => item.name === name);
    assert.equal(row.status, code === 'unavailable' ? 'error' : 'warn');
    assert.equal(row.category, code === 'unavailable' ? undefined : 'permission');
    assert.equal(row.actionable, true);
    if (row.category === 'permission') assert.match(row.detail, /ยังยืนยันสถานะบริการไม่ได้/);
  }
  assert.equal(report[0], rows.filter(row => row.actionable).length);
  assert.equal(report[1], 'staff@example.com');
  assert.ok(Number.isFinite(report[2]), 'Publish the completion timestamp with the count');
}
const emptyRows = await check({}, { allRows: true, getDoc: async () => ({ exists: () => false }) });
for (const name of ['appSettings/global', 'Service worker', 'Cache storage']) {
  const row = emptyRows.find(item => item.name === name);
  assert.equal(row.status, 'info');
  assert.equal(row.actionable, false);
}
assert.equal(emptyRows.find(row => row.name === 'ข่าวสาร').status, 'ok', 'An empty collection is readable');
console.log('Health check severity: denied access, unavailable service, informational results and badge count passed.');
