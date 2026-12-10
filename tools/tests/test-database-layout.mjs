import test from 'node:test';
import assert from 'node:assert/strict';
import {mapDocument,assertUniqueTargets,observedDatasetYears} from '../migrations/database-layout.mjs';
test('unknown children fail closed rather than disappearing during migration',()=>{
  assert.throws(()=>mapDocument('userProfiles/u/privateSecrets/s'),/Unmapped/);
  assert.throws(()=>mapDocument('unexpected/x'),/Unmapped/);
});
test('absent parent does not prevent mapping descendant grants and browser markers',()=>{
  assert.equal(mapDocument('projectAccess/2568/members/u').target,'projects/2568/members/u');
  assert.equal(mapDocument('site_page_visitors/home/unique/2026-12-10/browsers/b').target,'system/analytics/pageVisits/home/unique/2026-12-10/browsers/b');
});
test('legacy authority and retained staff history do not overwrite the account',()=>{
  const a=mapDocument('staffProfiles/example@example.invalid');
  const b=mapDocument('staffAccounts/u');
  const c=mapDocument('staffAccounts/u/applications/app');
  const d=mapDocument('staffApplications/app');
  assertUniqueTargets([a,b,c,d]);
  assert.match(a.target,/legacyProfiles/);assert.match(c.target,/legacyApplications/);
});
test('dataset year is never guessed from a name and v1/v2 collisions are rejected',()=>{
  assert.throws(()=>mapDocument('projectDatasets/year2568-initial/projects/p'),/verified binding/);
  assert.equal(mapDocument('projectDatasets/year2568-initial/projects/p',{datasetYears:observedDatasetYears}).target,'projects/2568/datasets/year2568-initial/projects/p');
  const context={datasetYears:{'projectDatasets/shared':'2568','projectRecordDatasets/shared':'2568'}};
  assert.throws(()=>assertUniqueTargets([mapDocument('projectDatasets/shared',context),mapDocument('projectRecordDatasets/shared',context)]),/collision/);
});
test('service-local requests remain separate and IDs are preserved',()=>{
  const entries=['borrowAssetRequests','budgetApprovalRequests','staffApplications'].map(c=>mapDocument(c+'/same-id'));
  assertUniqueTargets(entries);assert(entries.every(e=>e.target.endsWith('/same-id')));
  assert.throws(()=>mapDocument('projectAccess/not-a-year/members/u'),/academic year/);
});
