import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';
const context=vm.createContext({});
vm.runInContext(await fs.readFile(new URL('../../web/js/features/news/app.news.js',import.meta.url),'utf8'),context);
const items=[
 {id:'old-pin',pinned:true,date:'2026-01-01'},
 {id:'latest',date:'2026-12-14'},
 {id:'new-pin',pinned:true,date:'2026-12-01'},
 {id:'older',date:'2026-11-15'},
 {id:'middle',date:'2026-12-13'}
];
const ids=(items,limit)=>Array.from(context.getHomeNewsItems(items,limit),item=>item.id);
test('one latest pinned item followed by latest ordinary news, without mutating source',()=>{
 const before=JSON.stringify(items);
 assert.deepEqual(ids(items,3),['new-pin','latest','middle']);
 assert.equal(JSON.stringify(items),before);
 assert.deepEqual(ids(items,2),['new-pin','latest']);
});
test('without pins, all slots show latest news',()=>{
 assert.deepEqual(ids(items.filter(item=>!item.pinned),3),['latest','middle','older']);
});
test('only pinned news still shows at most one, and empty input stays empty',()=>{
 assert.deepEqual(ids(items.filter(item=>item.pinned),3),['new-pin']);
 assert.deepEqual(ids([],3),[]);
});
