import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareIndexes, inspectSource} from '../migrations/production-preparation.mjs';
import {sealBackup} from '../migrations/typed-backup.mjs';
const project = 'departmentwebsite-5aec1';
const doc = (path, fields = {}) => ({path, fields, createTime:'2026-12-10T00:00:00Z', updateTime:'2026-12-10T00:00:00Z'});
const backup = documents => sealBackup({project, roots:[...new Set(documents.map(d=>d.path.split('/')[0]))], documents, startedAt:'2026-12-10T00:00:00Z', finishedAt:'2026-12-10T00:00:01Z'});
const inventory = b => ({project, completeForScope:true, collections:b.payload.roots.map(path=>({path,count:b.payload.documents.filter(d=>d.path.split('/')[0]===path&&d.path.split('/').length===2).length}))});
test('indexes retain legacy entries and deduplicate shared destination collection signatures without broadening query scope', () => {
  const fields=[{fieldPath:'status',order:'ASCENDING'}];
  const indexes=['budgetApprovalRequests','borrowAssetRequests'].map(collectionGroup=>({collectionGroup,queryScope:'COLLECTION',fields}));
  const out=prepareIndexes({indexes,fieldOverrides:[]});
  assert.equal(out.indexes.length,3);assert.deepEqual(out.indexes.find(i=>i.collectionGroup==='requests'),{collectionGroup:'requests',queryScope:'COLLECTION',fields});
  assert.deepEqual(out.indexes.filter(i=>i.collectionGroup!=='requests'),indexes);
  assert.throws(()=>prepareIndexes({indexes:[{...indexes[0],collectionGroup:'unknown'}]}),/Unmapped/);
  assert.throws(()=>prepareIndexes({indexes,fieldOverrides:[{ttl:true}]}),/explicitly/);
});
test('actual selectors supply year bindings and full-copy planning validates references and string paths', () => {
 const b=backup([doc('projectLiveConfig/2568',{datasetId:{stringValue:'actual'}}),doc('projectDatasets/actual'),doc('projectDatasets/actual/projects/a'),doc('staffAccounts/u',{legacyProfilePath:{stringValue:'staffProfiles/missing'}}),doc('newsItems/n',{ref:{referenceValue:`projects/${project}/databases/(default)/documents/staffProfiles/missing`}})]);
 const result=inspectSource(b,inventory(b));assert.equal(result.documents,5);assert.equal(result.datasetYears['projectDatasets/actual'],'2568');assert.equal(result.referenceCount,1);assert.equal(result.stringPathTransforms,1);assert.equal(result.readyForProductionWrites,false);
});
test('unknown data, stale root inventory, cross-database refs and unbound datasets block preparation', () => {
 for(const d of [doc('unknown/x'),doc('projectDatasets/unbound'),doc('newsItems/n',{ref:{referenceValue:'projects/other-project/databases/(default)/documents/newsItems/a'}})]) {
  const b=backup([d]);assert.throws(()=>inspectSource(b,inventory(b)));
 }
 const b=backup([doc('newsItems/n')]);assert.throws(()=>inspectSource(b,{...inventory(b),collections:[]}),/Root set/);
});
test('live count drift is reported without claiming snapshot consistency',()=>{
 const b=backup([doc('newsItems/n')]);const i=inventory(b);i.collections[0].count++;
 const r=inspectSource(b,i);assert.equal(r.rootCountsChangedDuringRead,1);assert.equal(r.consistentSnapshot,false);
});

test('schema strings cannot silently choose a different runtime and multiple selectors cannot bind one dataset to different years',()=>{
 const badSchema=backup([doc('projectLiveConfig/2568',{datasetId:{stringValue:'a'},recordSchemaVersion:{stringValue:'2'}}),doc('projectRecordDatasets/a')]);
 assert.throws(()=>inspectSource(badSchema,inventory(badSchema)),/selector/);
 const conflicting=backup([doc('projectLiveConfig/2568',{datasetId:{stringValue:'a'}}),doc('projectLiveConfig/2569',{datasetId:{stringValue:'a'}}),doc('projectDatasets/a')]);
 assert.throws(()=>inspectSource(conflicting,inventory(conflicting)),/conflicting/);
});
