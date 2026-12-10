import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {releaseConfig,releaseFunctionsIndex,RELEASE_STAGES,RELEASE_FUNCTIONS,validateEndpoints} from '../migrations/release-candidate.mjs';
const source=readFileSync('web/js/core/app.config.js','utf8');
const runtime=readFileSync('web/js/core/app.migration-runtime.js','utf8');
const context=code=>{const c=vm.createContext({Headers,fetch:async(url,init)=>({url,epoch:init.headers.get('X-SGCU-Layout-Epoch')})});c.window=c;vm.runInContext(code,c);return c;};
test('all four artifacts choose correct paths and fixed HTTP epoch while retaining real endpoints and CSV settings',async()=>{
 for(const [stage,selected]of Object.entries(RELEASE_STAGES)){
  const c=context(releaseConfig(source,stage));
  for(const file of ['app.content-layout.js','app.organization-layout.js','app.service-layout.js','app.people-layout.js','app.system-layout.js'])vm.runInContext(readFileSync('web/js/core/'+file,'utf8'),c);
  vm.runInContext(runtime,c);
  assert.equal((await c.sgcuMigrationFetch('/test')).epoch,String(selected.epoch));
  const grouped=selected.layout==='grouped-v1';
  assert.equal(c.sgcuPeopleLayout.collection('staffProfiles'),grouped?'personnel/main/legacyProfiles':'staffProfiles');
  assert.equal(c.sgcuServiceLayout.collection('budgetApprovalRequests'),grouped?'services/budget/requests':'budgetApprovalRequests');
  assert.equal(c.sgcuContentLayout.collection('newsItems'),grouped?'content/main/news':'newsItems');
  assert.equal(c.sgcuSystemLayout.collection('auditLogs'),grouped?'system/audit/generalEvents':'auditLogs');
  assert.equal(c.SGCU_APP_CONFIG.projectLive.enabled,true);assert.match(c.SGCU_APP_CONFIG.projectLive.apiUrl,/departmentwebsite-5aec1/);
  assert.equal(c.SGCU_APP_CONFIG.features.borrowAssets.useCsvAssetCatalog,true);
  c.SGCU_APP_CONFIG.firestore.layoutEpoch=99;assert.equal((await c.sgcuMigrationFetch('/test')).epoch,String(selected.epoch));
 }
 assert.throws(()=>releaseConfig(source,'unexpected'));
});
test('release excludes retention exports and refuses source drift or unexpected function sets',()=>{
 const index=readFileSync('functions/index.js','utf8');
 assert(!releaseFunctionsIndex(index).includes('export {retention,expireRetainedData}'));
 assert.throws(()=>releaseFunctionsIndex(index.replace('expireRetainedData','changed')));
 const endpoints=Object.fromEntries(RELEASE_FUNCTIONS.map(name=>[name,{__endpoint:{}}]));
 assert.equal(validateEndpoints(endpoints).length,15);
 assert.throws(()=>validateEndpoints({...endpoints,expireRetainedData:{__endpoint:{}}}));
});

test('production review keeps exact source versions, maps native references, and cannot be used as an executable plan',async()=>{
 const {copyReview}=await import('../migrations/build-copy-review.mjs');
 const {sealBackup,validatePlan,fieldDigest}=await import('../migrations/typed-backup.mjs');
 const project='departmentwebsite-5aec1',ref='projects/'+project+'/databases/(default)/documents/';
 const source=sealBackup({project,roots:['newsItems'],documents:[{path:'newsItems/a',createTime:'2026-12-10T00:00:00Z',updateTime:'2026-12-10T00:00:00.123456789Z',fields:{ref:{referenceValue:ref+'staffProfiles/missing'},large:{integerValue:'9223372036854775807'}}}],startedAt:'2026-12-10T00:00:00Z',finishedAt:'2026-12-10T00:00:01Z'});
 const review=copyReview(source,{project,completeForScope:true,collections:[{path:'newsItems',count:1}]},'a'.repeat(64));
 const record=review.payload.records[0];assert.equal(record.target,'content/main/news/a');assert.equal(record.sourceUpdateTime,'2026-12-10T00:00:00.123456789Z');assert.equal(record.fields.ref.referenceValue,ref+'personnel/main/legacyProfiles/missing');assert.equal(record.fields.large.integerValue,'9223372036854775807');assert.equal(record.hash,fieldDigest(record.fields));assert.equal(review.payload.readyToApply,false);assert.throws(()=>validatePlan(review));
});

test('committed Pages policy cannot mix a stage, layout and epoch or use a truthy string to enable publishing',async()=>{
 const {publishingPolicy}=await import('../migrations/release-candidate.mjs');
 assert.equal(publishingPolicy({stage:'bootstrap',epoch:0,layout:'legacy',publishEnabled:false}).publishEnabled,false);
 assert.equal(publishingPolicy({stage:'rollback',epoch:3,layout:'grouped-v1',publishEnabled:true}).epoch,3);
 assert.throws(()=>publishingPolicy({stage:'grouped',epoch:1,layout:'grouped-v1',publishEnabled:true}));
 assert.throws(()=>publishingPolicy({stage:'bootstrap',epoch:0,layout:'legacy',publishEnabled:'true'}));
});
