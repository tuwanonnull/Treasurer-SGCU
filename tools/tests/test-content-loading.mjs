import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync('web/js/features/content/app.content-management.js', 'utf8');
const html = fs.readFileSync('web/partials/content-management-staff.html', 'utf8');
for (const [kind, loader, next] of [
  ['News', 'loadNewsItems', 'saveNewsItem'],
  ['Documents', 'loadDocuments', 'importSheetToFirestore']
]) {
  const shell = html.match(new RegExp(`<tbody id="content${kind}TableBody"[^>]*>([\\s\\S]*?)</tbody>`))[1];
  assert.equal((shell.match(/content-list-skeleton-row/g) || []).length, 3);
  const begin = source.indexOf(`  const ${loader} = async () => {`);
  const code = source.slice(begin, source.indexOf(`  const ${next} =`, begin));
  for (const outcome of ['success', 'empty', 'error']) {
    let resolve, reject, calls = 0;
    const pending = new Promise((yes, no) => { resolve = yes; reject = no; });
    const fetch = () => { calls++; return pending; };
    const state = { isLoading: false, items: [] };
    const tableBody = { innerHTML: '', setAttribute(key, value) { this[key] = value; } };
    const ctx = vm.createContext({ state, tableBody, listSkeletonHtml: shell,
      tableCaption: {}, pagination: {}, NEWS_COLLECTION: 'news',
      store: () => ({ db: {}, collection: () => ({}), getDocs: fetch }),
      loadDocumentsFromFirestore: fetch,
      loadDocumentsFromSheet: async () => [],
      window: { sgcuContentLayout: { grouped: () => true } },
      normalizeNewsDoc: item => item, sortItems: items => items,
      syncFilterOptions() {}, syncReorderUi() {}, setMessage() {},
      console: { error() {} },
      renderRows() {
        assert.equal(state.isLoading, false);
        tableBody.innerHTML = state.items.length ? 'data rows' : 'empty state';
      }
    });
    vm.runInContext(code + `globalThis.load = ${loader};`, ctx);
    const loading = ctx.load();
    assert.equal(tableBody.innerHTML, shell, `${kind}: skeleton shown while pending`);
    assert.equal(tableBody['aria-busy'], 'true');
    await ctx.load();
    assert.equal(calls, 1, 'Repeated refresh must not start overlapping loads');
    if (outcome === 'error') reject(new Error('offline'));
    else resolve(outcome === 'empty' ? [] : [{ title: 'News', name: 'Document' }]);
    await loading;
    assert.equal(state.isLoading, false);
    assert.equal(tableBody['aria-busy'], 'false');
    assert.notEqual(tableBody.innerHTML, shell, 'Skeleton must stop on success, empty result and error');
    if (outcome !== 'error') assert.equal(tableBody.innerHTML, outcome === 'empty' ? 'empty state' : 'data rows');
    else assert.match(tableBody.innerHTML, /ไม่สามารถโหลด/);
    if (kind === 'News') {
      ctx.store = () => ({});
      await ctx.load();
      assert.equal(tableBody['aria-busy'], 'false');
      assert.match(tableBody.innerHTML, /ยังไม่เชื่อมต่อ/);
    }
  }
}
// Filter callbacks must leave the loading skeleton in place.
for (const match of source.matchAll(/  const renderRows = \(\) => \{([\s\S]*?)    const visibleItems/g)) {
  const ctx = vm.createContext({ state: { isLoading: true } });
  vm.runInContext(`globalThis.render = () => {${match[1]} throw Error('Rendered before loading completed'); };`, ctx);
  ctx.render();
}
console.log('Content skeletons: initial shell, pending refresh, filters, success, empty and error states passed.');
