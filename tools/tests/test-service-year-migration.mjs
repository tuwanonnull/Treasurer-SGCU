import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Local emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url)),{initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
const app=initializeApp({projectId:'demo-budget-meeting'}),db=getFirestore(app);
const run=apply=>spawnSync(process.execPath,['tools/migrations/backfill-service-year-access.mjs','--project=demo-budget-meeting',...(apply?['--apply']:[])],{encoding:'utf8',env:process.env});
try{
 await db.doc('staffProfiles/valid@chula.ac.th').set({positions:[{code:'SGCU68.10.00.01-001'}]});await db.doc('staffProfiles/conflict@chula.ac.th').set({positions:[{code:'SGCU68.10.00.01-001',academicYear:'2569'}]});
 let result=run(false);assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(result.stdout).unresolved,1);
 result=run(true);assert.equal(result.status,1);assert.equal((await db.doc('staffProfiles/valid@chula.ac.th').get()).data().budgetAcademicYears,undefined);
 await db.doc('staffProfiles/conflict@chula.ac.th').delete();
 result=run(true);assert.equal(result.status,0,result.stderr);assert.deepEqual((await db.doc('staffProfiles/valid@chula.ac.th').get()).data().budgetAcademicYears,['2568']);
 result=run(true);assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(result.stdout).applied,0);
 const audits=await db.collection('staffYearAudit').where('action','==','backfill-service-year-access').get();const ownAudits=audits.docs.filter(doc=>doc.data().path==='staffProfiles/valid@chula.ac.th');assert.equal(ownAudits.length,1);assert.deepEqual(ownAudits[0].data().previousFields,[]);assert.equal(ownAudits[0].data().before.budgetAcademicYears,null);
 console.log('Service year migration: ambiguous years block all initial writes, dry-run is read-only, reviewed grants apply atomically, audit has before-state, repeated apply is a no-op passed.');
}finally{await deleteApp(app)}
