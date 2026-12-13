import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {MIGRATION_COHORTS} from '../../functions/migration-runtime.js';
import {peopleDatabase} from '../../functions/people-layout.js';
import {systemDatabase} from '../../functions/system-layout.js';
import {sweepRetention} from '../../functions/retention-service.js';
import {createClient,copyPlan,verifyPlan} from '../migrations/firestore-transfer-rest.mjs';
import {buildPlan,validateBackup} from '../migrations/typed-backup.mjs';

assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/);
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const id=randomUUID().slice(0,8),projectId='demo-retention-'+id,targetProject='demo-restore-'+id;
const app=initializeApp({projectId}),raw=getFirestore(app);
const now=Date.parse('2026-12-13T12:00:00+07:00'),old=new Date('2020-01-01');
const put=(path,data)=>raw.doc(path).set(data);
const policy='system/retention/settings/policy',latest='system/retention/runs/latest';
const poll='services/budget/polls/old',budget='services/budget/requests/open';
const browsers='system/analytics/dailyUniqueVisits/2020-01-01/browsers';
try{
  await put('system/migrations/control/runtime',{epoch:2,writesPaused:false});
  for(const c of MIGRATION_COHORTS)await put('system/migrations/layout/'+c,{activeLayout:'grouped-v1',writesPaused:false});
  const db=await systemDatabase(await peopleDatabase(raw));
  await put(policy,{mode:'preview',legacyStartedAt:old});
  for(let i=0;i<9;i++){
    await put('services/borrowing/requests/'+i,{status:'returned',returnedAt:old});
    await put(browsers+'/'+i,{createdAt:old});
  }
  await put('services/rooms/bookings/old',{status:'completed',endAt:old});
  await put(budget,{status:'approved',createdAt:old});
  await put(poll,{status:'closed',closedAt:old});
  await put(poll+'/ballots/demo',{vote:'yes'});
  await put('personnel/main/legacyProfiles/demo@example.com',{positions:[
    {name:'เหรัญญิก',code:'SGCU63.10.00.01-001',active:false,approvedAt:old},
    {name:'ผู้ช่วย',code:'SGCU63.10.01.04-001',approvedAt:old}
  ]});

  // Save the quiescent fixture before deletion. Restore to a separate, empty demo project.
  const source=await createClient({project:projectId}),target=await createClient({project:targetProject});
  const backup=JSON.parse(JSON.stringify(await source.exportRoots(await source.collections())));
  assert.ok(backup.payload.documents.some(d=>d.path===poll+'/ballots/demo'));
  assert.throws(()=>validateBackup({...backup,checksum:'corrupt'}));
  const plan=buildPlan(backup,{mode:'restore',targetProject});
  const complete=await sweepRetention({db,now});
  assert.equal(complete.candidates,21);
  assert.equal(complete.deleted,0);
  assert.equal(complete.failed,0);
  const baseline=(await raw.doc(latest).get()).data();
  assert.equal(baseline.deadlines.review.budgetApprovalRequests,1);
  // A fresh time budget per invocation expires within pages, including the visitor group.
  function slice(){
    let elapsed=0;
    return sweepRetention({db,now,limit:8,clock:()=>{elapsed+=60000;return elapsed;}});
  }
  let result,rounds=0;
  do{
    result=await slice();
    assert.equal(result.deleted,0);
    assert.ok(++rounds<20,'sweep failed to reach the end');
  }while(result.incomplete);
  assert.ok(rounds>2);
  assert.deepEqual((await raw.doc(latest).get()).data(),baseline);
  assert.deepEqual(result,complete);
  // A new policy must never inherit preview progress or counts.
  let partial=await slice();
  for(let i=0;i<rounds && !partial.candidates;i++)partial=await slice();
  assert.ok(partial.incomplete && partial.candidates>0);
  await put(policy,{mode:'enabled',legacyStartedAt:old});
  const enabled=await sweepRetention({db,now});
  assert.equal(enabled.deleted,21);
  assert.equal(enabled.failed,0);
  assert.equal((await raw.doc(poll+'/ballots/demo').get()).exists,false);
  assert.ok((await raw.doc(budget).get()).exists);
  assert.deepEqual((await raw.doc('personnel/main/legacyProfiles/demo@example.com').get()).data().positions.map(p=>p.name),['เหรัญญิก']);
  assert.equal((await sweepRetention({db,now})).deleted,0);
  assert.equal((await copyPlan(target,plan,{stopAfter:3})).complete,false);
  const restored=await copyPlan(target,plan);
  assert.ok(restored.complete && restored.resumed===3);
  const {verified}=await verifyPlan(target,plan);
  assert.equal(verified,backup.payload.documents.length);
  console.log({rounds,scanned:result.scanned,deletedInDemo:enabled.deleted,restoredAndVerified:verified});
}finally{await deleteApp(app);}
