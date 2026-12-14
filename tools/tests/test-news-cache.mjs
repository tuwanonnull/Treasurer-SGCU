import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';

const source = await fs.readFile(new URL('../../web/js/features/news/app.news.js', import.meta.url), 'utf8');
function fixture({ items = [], offline = false, grouped = true, publishedItems = [] } = {}) {
  let reads = 0;
  let saved;
  const old = { title: 'Old news', id: 'old', status: 'published' };
  const context = vm.createContext({
    console: { error() {}, warn() {} },
    window: {
      sgcuContentLayout: { grouped: () => grouped, cacheKey: key => key, collection: () => 'cache' },
      sgcuFirestore: {
        db: {}, doc: () => ({}), collection: () => ({}),
        where: (...args) => args, query: (...args) => args,
        getDocs: () => { throw Error('Must read server'); },
        getDocsFromServer: async () => ({ forEach: callback => publishedItems.forEach(item => callback({ id: item.id, data: () => item })) }), getDoc: () => { throw Error('Must read server'); },
        getDocFromServer: async () => {
          reads++;
          if (offline) throw Error('Offline');
          return { exists: () => true, data: () => ({ items }) };
        }
      }
    },
    CACHE_KEYS: { NEWS: 'news' }, NEWS_SHEET_CSV: '',
    getCache: () => ({ source: 'publicCache', items: [old] }),
    setCache: (key, data) => { saved = data; },
    clearLoadError() {}, recordLoadError() {}
  });
  vm.runInContext(`let newsItems = []; ${source}
    toggleNewsSkeleton = () => {};
    renderNewsList = () => {};
  `, context);
  return {
    async load() { await vm.runInContext('loadNewsFromSheet()', context); },
    state() { return vm.runInContext('({ titles: newsItems.map(item => item.title), cached: newsUsingCachedData })', context); },
    get reads() { return reads; }, get saved() { return saved; }
  };
}

test('a valid local cache does not prevent checking the server', async () => {
  const app = fixture({ items: [{ id: 'new', title: 'Updated news', status: 'published' }] });
  await app.load();
  assert.equal(app.reads, 1);
  assert.equal(app.state().titles.join(), 'Updated news');
  assert.equal(app.state().cached, false);
  assert.equal(app.saved.items[0].title, 'Updated news');
});
for (const grouped of [true, false]) {
  test(`an empty server result clears stale news (grouped=${grouped})`, async () => {
    const app = fixture({ items: [], grouped });
    await app.load();
    assert.equal(app.state().titles.length, 0);
    assert.equal(app.saved.items.length, 0);
    assert.equal(app.state().cached, false);
  });
}
test('server failure preserves local news and marks it as cached', async () => {
  const app = fixture({ offline: true });
  await app.load();
  assert.equal(app.reads, 1);
  assert.equal(app.state().titles.join(), 'Old news');
  assert.equal(app.state().cached, true);
  assert.equal(app.saved, undefined);
});

test('a full preview cache loads published news beyond the first 30', async () => {
  const items = Array.from({ length: 35 }, (_, i) => ({ id: `news-${i}`, title: `News ${i}`, status: 'published' }));
  const app = fixture({ items: items.slice(0, 30), publishedItems: items });
  await app.load();
  assert.equal(app.state().titles.length, 35);
  assert.equal(app.saved.items.length, 35);
  assert.equal(app.state().cached, false);
});
