import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source = await fs.readFile(new URL('../../web/js/features/budget/app.budget-staff.js', import.meta.url), 'utf8');
const code = source.slice(source.indexOf('  const loadCodeRunRequests ='), source.indexOf('  const clearProjectCodes ='));
const normalizeText = value => String(value ?? '').trim();
const normalizeAcademicYearText = value => Number(value) < 100 ? String(Number(value) + 2500) : String(value);
const row = (id, extra = {}) => ({ id, budgetRoundYear: '2569', organizationName: 'Org', organizationCode: 'SGCU-01.00', projectName: id, status: 'approved', operationEndDate: '2026-12-01', ...extra });
function setup(extra = {}) {
  const messages = [];
  const resultEl = { textContent: '' };
  const context = vm.createContext({
    normalizeText, normalizeAcademicYearText,
    COLLECTION_REQUESTS: 'requests', COLLECTION_SETTINGS: 'settings',
    resolveProjectCodeOrg: row => ({ name: row.organizationName, code: row.organizationCode || '' }),
    getDateOnlyTime: (value, fallback = 0) => Date.parse(value) || fallback,
    getCreatedAtTime: row => row.createdAt || 0,
    window: { sgcuAuditLog: { prepare: () => ({append(){}}) } }, document: { getElementById: () => resultEl },
    codeActionBusy: false, requestsLoadState: 'ready', settingsLoading: false, orgFiltersLoading: false,
    openProjectCodePreview: async () => true,
    actionMessageEl: {}, runCodeBtnEl: { textContent: 'รันรหัสโครงการ' },
    setMessage: (el, text) => messages.push(text),
    getCurrentBudgetAcademicYear: () => '2569', getOrgCodeMap: async () => new Map(),
    loadProjectSourceConfigs: async () => [{ year: '2569', projectUrl: 'test.csv' }],
    isPublishedHtmlSheetUrl: () => false,
    fetchTextWithProgress: async () => '',
    parseCsvRows: () => [['title'], ['Project Code'], ['SGCU-01.00.010']],
    findColIndex: header => header?.indexOf('Project Code') ?? -1,
    ...extra
  });
  context.setCodeActionBusy = busy => { context.codeActionBusy = busy; };
  vm.runInContext(code + '\nglobalThis.api = { clearProjectCodeBatch, loadCodeRunRequests, loadProjectStatusRowsForYear, buildProjectCodePlan, proposeProjectCodes, projectCodePreviewSignature, allocateProjectCode, executeProjectCodePlan, runProjectCodes };', context);
  return { ...context.api, context, messages, resultEl };
}

// A small optimistic transaction store: callbacks overlap, conflicting reads
// retry, and failed commits publish none of their writes.
function store(rows) {
  const data = new Map(rows.map(r => [`requests/${r.id}`, structuredClone(r)]));
  const versions = new Map();
  const api = {
    db: {}, attempts: 0, failId: '',
    doc: (db, collection, id) => `${collection}/${id}`,
    collection: (db, name) => name,
    serverTimestamp: () => 'timestamp',
    getDocFromServer: async key => ({ exists: () => data.has(key), data: () => structuredClone(data.get(key)) }),
    getDocsFromServer: async name => ({ docs: [...data.entries()].filter(([key]) => key.startsWith(`${name}/`)).map(([key, value]) => ({ id: key.split('/')[1], data: () => structuredClone(value) })) }),
    async runTransaction(db, callback) {
      for (let attempt = 0; attempt < 20; attempt++) {
        api.attempts++;
        const reads = new Map(), writes = [];
        const transaction = {
          async get(key) {
            assert.equal(writes.length, 0, 'All reads must precede writes');
            reads.set(key, versions.get(key) || 0);
            const value = data.get(key);
            return { exists: () => value !== undefined, data: () => structuredClone(value) };
          },
          set: (key, value) => writes.push([key, value, false]),
          update: (key, value) => writes.push([key, value, true])
        };
        const result = await callback(transaction);
        if ([...reads].some(([key, version]) => (versions.get(key) || 0) !== version)) continue;
        if (api.failId && writes.some(([key]) => key === `requests/${api.failId}`)) throw Object.assign(new Error('offline'), { code: 'unavailable' });
        for (const [key, value, merge] of writes) {
          data.set(key, merge ? { ...data.get(key), ...value } : value);
          versions.set(key, (versions.get(key) || 0) + 1);
        }
        return result;
      }
      throw new Error('transaction retries exhausted');
    }
  };
  return { api, data };
}
const h = setup();
const planFor = rows => h.buildProjectCodePlan(rows, [], '2569', new Map());

// Complete server reads include older records beyond the display's 1,000 cap,
// numeric/short years, and documents with no createdAt field.
{
  const rows = Array.from({ length: 1002 }, (_, i) => row(String(i)));
  rows.push(row('short', { budgetRoundYear: 69 }), row('old', { budgetRoundYear: '2568' }));
  const db = store(rows);
  const loaded = await h.loadCodeRunRequests(db.api, '2569');
  assert.equal(loaded.length, 1003);
  assert.ok(loaded.some(r => r.id === '1001'));
}
// Stable ordering and high-water marks include rejected requests and legacy
// hyphenated codes in Project Status, even when the old prefix differs.
{
  const rows = [row('b'), row('a'), row('existing', { status: 'rejected', projectCodeGenerated: 'SGCU-01.00.018' })];
  const plan = h.buildProjectCodePlan(rows, [{ code: 'OLD-025', orgName: 'Org' }], '2569', new Map());
  assert.equal(plan[0].row.id, 'a');
  assert.equal(plan[0].floor, 25);
  assert.equal(plan.length, 2);
  assert.throws(() => planFor([row('a', { projectCodeGenerated: 'P.001' }), row('b', { projectCodeGenerated: 'P.001' })]), /รหัสซ้ำ/);
  assert.throws(() => planFor([row('a', { organizationCode: '' })]), /รหัสองค์กร/);
}
// Two clients cannot issue the same code, and a repeated request is idempotent.
{
  const rows = [row('a'), row('b')], db = store(rows), plan = planFor(rows);
  const results = await Promise.all(plan.map(item => h.allocateProjectCode(db.api, item)));
  assert.equal(new Set(results.map(r => r.code)).size, 2);
  assert.ok(db.api.attempts > 2, 'A conflicting read must retry');
  assert.equal((await h.allocateProjectCode(db.api, plan[0])).status, 'skipped');
  assert.equal([...db.data.keys()].filter(k => k.includes('reservation')).length, 2);
  // Clearing a visible code must not release its number.
  db.data.get('requests/a').projectCodeGenerated = '';
  const again = await h.allocateProjectCode(db.api, plan[0]);
  assert.equal(again.code, 'SGCU-01.00.003');
}
{
  const db = store([row('a')]), item = planFor([row('a')])[0];
  const results = await Promise.all([h.allocateProjectCode(db.api, item), h.allocateProjectCode(db.api, item)]);
  assert.equal(results.filter(r => r.status === 'assigned').length, 1);
  assert.equal(results.filter(r => r.status === 'skipped').length, 1);
}
// Concurrent edits/cancellations are re-read rather than overwritten.
{
  const db = store([row('a')]), item = planFor([row('a')])[0];
  db.data.get('requests/a').organizationCode = 'DIFFERENT';
  await assert.rejects(h.allocateProjectCode(db.api, item), /ข้อมูลโครงการเปลี่ยน/);
  assert.equal(db.data.size, 1);
  db.data.get('requests/a').status = 'cancelled';
  await assert.rejects(h.allocateProjectCode(db.api, item), /ข้อมูลโครงการเปลี่ยน/);
}
// Failed commits leave no orphan counter/reservation; retry skips successes.
{
  const rows = [row('a'), row('b'), row('c')], db = store(rows), plan = planFor(rows);
  db.api.failId = 'b';
  const first = await h.executeProjectCodePlan(db.api, plan);
  assert.equal(first.assigned.length, 1);
  assert.equal(first.failed.length, 1);
  assert.equal(first.remaining, 1);
  assert.equal(db.data.get('settings/project-code-counter:2569:SGCU-01.00').lastSequence, 1);
  assert.equal(db.data.get('requests/b').projectCodeGenerated, undefined);
  db.api.failId = '';
  const second = await h.executeProjectCodePlan(db.api, plan);
  assert.equal(second.skipped, 1);
  assert.equal(second.assigned.length, 2);
  assert.equal(db.data.get('requests/c').projectCodeGenerated, 'SGCU-01.00.003');
}
// A conflicting reservation is a hard failure, never silently overwritten.
{
  const db = store([row('a')]);
  db.data.set('settings/project-code-reservation:2569:SGCU-01.00.001', { requestId: 'other' });
  await assert.rejects(h.allocateProjectCode(db.api, planFor([row('a')])[0]), /ถูกจองแล้ว/);
  assert.equal(db.data.get('requests/a').projectCodeGenerated, undefined);
}
// Source failures, wrong-year sources and malformed sheets cannot allocate.
for (const overrides of [
  { loadProjectSourceConfigs: async () => { throw new Error('source offline'); } },
  { loadProjectSourceConfigs: async () => [{ year: '2568', projectUrl: 'old' }] },
  { fetchTextWithProgress: async () => { throw new Error('sheet offline'); } },
  { parseCsvRows: () => [['title'], ['unexpected HTML']] }
]) {
  const db = store([row('a')]);
  const ui = setup({ ...overrides, getFirestore: () => db.api });
  await ui.runProjectCodes();
  assert.equal(db.api.attempts, 0);
  assert.ok(ui.messages.at(-1).startsWith('ยังไม่ได้บันทึกรหัส:'));
  assert.equal(ui.context.codeActionBusy, false);
}
// A verified empty sheet is valid; strict fetch options are passed.
{
  const ui = setup({
    loadProjectSourceConfigs: async options => { assert.equal(options.strict, true); return [{ year: '2569', projectUrl: 'test' }]; },
    parseCsvRows: () => [['title'], ['Project Code']]
  });
  assert.equal((await ui.loadProjectStatusRowsForYear('2569')).length, 0);
}
// Partial progress reaches the user and audit trail; retry recovers safely.
{
  const db = store([row('a'), row('b')]), audits = [];
  db.api.failId = 'b';
  const ui = setup({ getFirestore: () => db.api, window: { sgcuAuditLog: { prepare: event => ({append(_tx,before,after){audits.push({...event,before,after});_tx.set("audit/"+after.projectName,{...event,before,after});}}) } } });
  await ui.runProjectCodes();
  assert.match(ui.messages.at(-1), /สำเร็จ 1 รายการ.*ไม่สำเร็จ 1 รายการ/);
  assert.match(ui.resultEl.textContent, /b/);
  assert.equal(ui.context.runCodeBtnEl.textContent, 'ทำต่อรายการที่เหลือ');
  assert.equal([...db.data.keys()].filter(key => key.startsWith("audit/")).length, 1);
  db.api.failId = '';
  await ui.runProjectCodes();
  assert.equal(db.data.get('requests/a').projectCodeGenerated, 'SGCU-01.00.011');
  assert.equal(db.data.get('requests/b').projectCodeGenerated, 'SGCU-01.00.012');
}
for (const state of [{ requestsLoadState: 'loading' }, { settingsLoading: true }, { orgFiltersLoading: true }, { codeActionBusy: true }]) {
  const db = store([row('a')]), ui = setup({ ...state, getFirestore: () => db.api });
  await ui.runProjectCodes();
  assert.equal(db.api.attempts, 0);
}
// Strict source config reads must not use or poison the normal display cache.
{
  const dataSource = await fs.readFile(new URL('../../web/js/features/project/app.data.js', import.meta.url), 'utf8');
  const fn = dataSource.slice(dataSource.indexOf('async function loadProjectSourceConfigs('), dataSource.indexOf('\nasync function resolveProjectSourceConfig'));
  const cached = Promise.resolve([{ year: 'old' }]);
  const ctx = vm.createContext({ PROJECT_SOURCES_CSV_URL: 'source', projectSourceLoadPromise: cached, window: {}, fetchTextWithProgress: async () => { throw new Error('offline'); } });
  vm.runInContext(fn, ctx);
  await assert.rejects(ctx.loadProjectSourceConfigs({ strict: true }), /offline/);
  assert.equal(ctx.projectSourceLoadPromise, cached);
}
console.log('Budget project codes: complete reads, source validation, concurrency, atomicity, idempotency, partial progress and recovery passed.');

// Preview reads do not reserve codes, cancellation writes nothing, and an
// intervening counter update cannot silently change an approved proposal.
{
  const db = store([row('a'), row('b')]);
  const preview = await h.proposeProjectCodes(db.api, planFor([row('a'), row('b')]));
  assert.equal(preview[0].proposedCode, 'SGCU-01.00.001');
  assert.equal(preview[1].proposedCode, 'SGCU-01.00.002');
  assert.equal(db.data.size, 2);
  db.data.set('settings/project-code-counter:2569:SGCU-01.00', { lastSequence: 5 });
  await assert.rejects(h.allocateProjectCode(db.api, preview[0]), /เลขที่เสนอเปลี่ยน/);
  assert.equal(db.data.get('requests/a').projectCodeGenerated, undefined);
}
{
  const db = store([row('a')]);
  const ui = setup({ getFirestore: () => db.api, openProjectCodePreview: async () => false });
  await ui.runProjectCodes();
  assert.equal(db.api.attempts, 0);
  assert.match(ui.messages.at(-1), /ยกเลิกแล้ว/);
}
{
  const db = store([row('a')]);let confirmations=0;
  const ui = setup({ getFirestore: () => db.api, openProjectCodePreview: async (preview, notice) => {
    confirmations++;
    if (confirmations === 1) { db.data.set('settings/project-code-counter:2569:SGCU-01.00', { lastSequence: 20 }); return true; }
    assert.match(notice, /เปลี่ยน/);
    assert.equal(preview.plan[0].proposedCode, 'SGCU-01.00.021');
    return false;
  } });
  await ui.runProjectCodes();
  assert.equal(confirmations, 2);
  assert.equal(db.data.get('requests/a').projectCodeGenerated, undefined);
}
console.log('Code preview: read-only proposals, cancellation, refreshed confirmation and transaction-time drift passed.');

// Clearing preserves concurrent changes and never releases reserved numbers.
{
  const rows = ['a', 'b', 'c'].map(id => row(id, { projectCodeGenerated: `P.${id}` }));
  const db = store(rows);
  db.data.set('settings/counter', { lastSequence: 9 });
  db.data.get('requests/b').projectCodeGenerated = 'NEW';
  db.data.get('requests/c').budgetRoundYear = '2570';
  const cleared = await h.clearProjectCodeBatch(db.api, rows, '2569');
  assert.equal(cleared.length, 1);
  assert.equal(db.data.get('requests/a').projectCodeGenerated, '');
  assert.equal(db.data.get('requests/b').projectCodeGenerated, 'NEW');
  assert.equal(db.data.get('requests/c').projectCodeGenerated, 'P.c');
  assert.equal(db.data.get('settings/counter').lastSequence, 9);
}
{
  const rows = ['a', 'b'].map(id => row(id, { projectCodeGenerated: `P.${id}` }));
  const db = store(rows); db.api.failId = 'b';
  await assert.rejects(h.clearProjectCodeBatch(db.api, rows, '2569'), /offline/);
  assert.equal(db.data.get('requests/a').projectCodeGenerated, 'P.a');
  db.api.failId = '';
  assert.equal((await h.clearProjectCodeBatch(db.api, rows, '2569')).length, 2);
}
console.log('Code clearing: concurrent changes preserved, atomic batches and recovery passed.');

// Every status can receive a code, including cancelled and rejected requests.
for (const status of ['cancelled', 'rejected']) {
  const db = store([row(status, { status })]);
  const ui = setup({ getFirestore: () => db.api });
  await ui.runProjectCodes();
  assert.equal(db.data.get(`requests/${status}`).projectCodeGenerated, 'SGCU-01.00.011');
  assert.equal(db.data.get(`requests/${status}`).status, status);
  await ui.runProjectCodes();
  assert.equal(db.data.get(`requests/${status}`).projectCodeGenerated, 'SGCU-01.00.011');
}
console.log('All statuses: cancelled and rejected requests receive codes without changing status or overwriting existing codes.');

{
  const db = store([row('a')]);
  const ui = setup({ getFirestore: () => db.api, fetchTextWithProgress: async () => { throw new Error('Fetch failed: 503'); } });
  await ui.runProjectCodes();
  assert.match(ui.messages.at(-1), /บริการข้อมูลอ้างอิงไม่พร้อมใช้งานชั่วคราว/);
  assert.ok(!ui.messages.at(-1).includes('Fetch failed'));
  assert.equal(db.api.attempts, 0);
}
