import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile('web/js/core/app.content-layout.js','utf8');
function context(config={}){const c=vm.createContext({window:{},SGCU_APP_CONFIG:config});vm.runInContext(source,c);return c;}
test('existing configuration and cache remain untouched until explicitly switched',()=>{
 const cfg={firestore:{collections:{newsItems:'customNews',publicCache:'publicCache'}},cache:{keys:{NEWS:'old-key'}}};
 const before=JSON.stringify(cfg),c=context(cfg),api=c.window.sgcuContentLayout;
 assert.equal(api.grouped(),false);assert.equal(api.collection('newsItems'),'customNews');assert.equal(api.cacheKey('old-key'),'old-key');assert.equal(JSON.stringify(cfg),before);
});
test('grouped content isolates its cache without moving other public cache consumers',()=>{
 const cfg={firestore:{contentLayout:'grouped-v1',collections:{publicCache:'publicCache'}}};const api=context(cfg).window.sgcuContentLayout;
 assert.equal(api.collection('newsItems'),'content/main/news');assert.equal(api.collection('downloadDocuments'),'content/main/documents');assert.equal(api.collection('publicCache'),'system/cache/entries');assert.notEqual(api.cacheKey('old-key'),'old-key');assert.equal(cfg.firestore.collections.publicCache,'publicCache');
});
test('grouped readers reject an unavailable SDK rather than treating it as empty data',async()=>{
 for(const [file,fn]of [['news/app.news.js','loadNewsFromFirestore'],['docs/app.downloads.js','loadDownloadDocumentsFromFirestore']]){
  const c=context({firestore:{contentLayout:'grouped-v1'}});vm.runInContext(await readFile('web/js/features/'+file,'utf8'),c);
  await assert.rejects(vm.runInContext(fn+'()',c),/ยังไม่พร้อม/);
 }
});
