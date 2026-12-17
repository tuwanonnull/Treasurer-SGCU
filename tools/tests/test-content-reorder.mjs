import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync('web/js/features/content/app.content-management.js', 'utf8');
const code = source.slice(source.indexOf('  const moveDraftCategoryBefore ='), source.indexOf('  const enterReorderMode ='));
const seed = () => [
  { id: 'a', category: 'A', categoryOrder: 10, sortOrder: 10 },
  { id: 'b', category: 'A', categoryOrder: 10, sortOrder: 20 },
  { id: 'c', category: 'A', categoryOrder: 10, sortOrder: 30 },
  { id: 'd', category: 'B', categoryOrder: 20, sortOrder: 10 },
  { id: 'e', category: 'C', categoryOrder: 30, sortOrder: 10 }
];
const sortDocuments = items => items.sort((a, b) => a.categoryOrder - b.categoryOrder || a.sortOrder - b.sortOrder);
const state = { draftItems: seed(), collapsedCategories: new Set(['B']) };
const context = vm.createContext({ state, sortDocuments, getCategoryKey: x => x,
  getCategoryOrderFor: () => 10,
  getOrderedCategories: items => [...new Map(sortDocuments([...items]).map(item => [item.category, { category: item.category, order: item.categoryOrder }])).values()]
});
vm.runInContext(code + '\nglobalThis.moveDocument = moveDraftDocumentToCategory; globalThis.moveCategory = moveDraftCategoryBefore;', context);
const ids = category => sortDocuments(state.draftItems.filter(item => item.category === category)).map(item => item.id).join(',');
context.moveDocument('a', 'A', 'c', 'before');
assert.equal(ids('A'), 'b,a,c', 'Downward drop before target must not drift past it');
state.draftItems = seed();
context.moveDocument('a', 'A', 'c', 'after');
assert.equal(ids('A'), 'b,c,a');
context.moveDocument('a', 'A', 'b', 'before');
assert.equal(ids('A'), 'a,b,c');
context.moveDocument('b', 'B');
assert.equal(ids('B'), 'd,b', 'Drop on category appends');
assert.equal(ids('A'), 'a,c');
assert.equal(state.collapsedCategories.has('B'), false);
assert.equal(context.moveDocument('a', 'A', 'a'), false);
assert.equal(context.moveDocument('missing', 'A'), false);
state.draftItems = seed();
context.moveCategory('A', 'C', 'before');
assert.equal(sortDocuments([...state.draftItems]).map(item => item.category).join(','), 'B,A,A,A,C');
context.moveCategory('A', 'C', 'after');
assert.equal(sortDocuments([...state.draftItems]).map(item => item.category).join(','), 'B,C,A,A,A');
console.log('Content reorder: before/after, both directions, cross-category, append and invalid targets passed.');
