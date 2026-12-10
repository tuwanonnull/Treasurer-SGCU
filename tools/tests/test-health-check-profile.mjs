import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source = await fs.readFile(new URL('../../web/js/features/staff/app.health-check.js', import.meta.url), 'utf8');
async function check(profile, { admin = false, legacy = false } = {}) {
  const window = {
    setTimeout, clearTimeout, addEventListener() {},
    sgcuAuth: { auth: { currentUser: { email: 'staff@example.com' } } },
    sgcuSystemAdminAccess: { isAdmin: () => admin, isLegacyHead: () => legacy },
    sgcuFirestore: {
      db: {}, doc: () => ({}), collection: () => ({}),
      getDoc: async () => ({ exists: () => true, data: () => profile }),
      getDocs: async () => ({ size: 0 })
    }
  };
  const context = vm.createContext({ window, document: { getElementById: () => null, querySelector: () => null }, navigator: {} });
  vm.runInContext(source, context);
  await window.sgcuHealthCheck.run();
  return window.sgcuHealthCheck.getRows().find(row => row.name === 'สิทธิ์ staff profile');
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
