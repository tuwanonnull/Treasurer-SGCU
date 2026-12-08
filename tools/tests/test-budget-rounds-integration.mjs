import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mutateBudgetRound,MAX_ATOMIC_ROUND_REQUESTS} from '../../functions/budget-rounds.js';
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Local emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));const {initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore,FieldValue}=require('firebase-admin/firestore');
const app=initializeApp({projectId:'demo-budget-meeting'}),db=getFirestore(app),ref=db.doc('budgetApprovalSettings/global');
const users=Object.fromEntries(['admin','head68','head69','staff'].map(uid=>[uid,{uid,email:uid+'@chula.ac.th',emailVerified:true}]));
const auth={verifyIdToken:async id=>({...users[id],email_verified:true}),getUser:async id=>users[id]},options={auth,db,timestamp:()=>FieldValue.serverTimestamp()};
const call=(id,input)=>mutateBudgetRound('Bearer '+id,input,options);
const round=(year)=>({id:'round'+year,year,roundNo:'1',deadline:'2026-12-31',deadlineTime:'23:59',budgetCeiling:100,budgetGroupCeilings:{A:60,B:40}});
const a=round('2568'),b=round('2569');
const save=(r,expectedRound)=>({action:'save',id:r.id,round:r,expectedRound});
try{
 await db.doc('systemAccess/administrators').set({members:[{uid:'admin',email:users.admin.email}]});
 for(const uid of ['head68','head69'])await db.doc('staffProfiles/'+users[uid].email).set({positions:[{name:'เหรัญญิก',code:`SGCU${uid.slice(-2)}.10.00.01-001`}]});
 await ref.set({budgetActiveRounds:[a,b],currentBudgetRoundId:a.id,budgetRoundYear:'2568',budgetCeiling:100,budgetGroupCeilings:{A:60,B:40},organizationRepresentativeAcademicYear:'2569',other:{preserve:true}});
 for(const flag of [{revoked:true},{revokedAt:123},{active:false}]){
  await db.doc('staffProfiles/'+users.head68.email).set({position:'เหรัญญิก',positionCode:'SGCU68.10.00.01-001',...flag});
  await assert.rejects(call('head68',save({...a,budgetCeiling:200},a)),{status:403});
 }
 await db.doc('staffProfiles/'+users.head68.email).set({positions:[{name:'เหรัญญิก',code:'SGCU68.10.00.01-001'}]});
 await assert.rejects(call('head68',save({...b,budgetCeiling:200},b)),{status:403});
 await assert.rejects(call('staff',save({...a,budgetCeiling:200},a)),{status:403});
 await assert.rejects(call('head68',save({...a,budgetCeiling:50},a)),{status:400});
 await assert.rejects(call('head68',save({...a,deadline:'2026-02-31'},a)),{status:400});
 // Different years can change concurrently without replacing each other's array entries.
 const results=await Promise.all([call('head68',save({...a,budgetGroupCeilings:{A:80}},a)),call('head69',save({...b,budgetCeiling:200},b))]);
 let settings=(await ref.get()).data();assert.equal(settings.budgetActiveRounds.find(r=>r.id===b.id).budgetCeiling,200);assert.deepEqual(settings.budgetGroupCeilings,{A:80});assert.deepEqual(settings.other,{preserve:true});assert.equal(settings.organizationRepresentativeAcademicYear,'2569');
 await assert.rejects(call('head68',save(a,a)),{status:409});
 let old=results[0].round;
 await db.doc('budgetApprovalRequests/round-test').set({budgetRoundId:a.id,budgetRoundYear:'2568',budgetRoundNo:'1',status:'pending',updatedAt:FieldValue.serverTimestamp()});
 await assert.rejects(call('admin',save({...old,year:'2569',roundNo:'Move year'},old)),{status:400});
 const renamed=await call('head68',save({...old,roundNo:'Revised'},old));old=renamed.round;
 assert.equal((await db.doc('budgetApprovalRequests/round-test').get()).data().budgetRoundNo,'Revised');assert.equal(renamed.syncedRequestCount,1);
 await assert.rejects(call('head68',{action:'delete',id:a.id,expectedRound:old,expectedRequests:[]}),{status:409});
 const request=await db.doc('budgetApprovalRequests/round-test').get();
 const deletion={action:'delete',id:a.id,expectedRound:old,expectedRequests:[{id:request.id,updatedAt:request.data().updatedAt}]};
 await assert.rejects(call('head69',deletion),{status:403});
 await db.doc('budgetApprovalRequests/round-test').update({updatedAt:FieldValue.serverTimestamp()});
 await assert.rejects(call('head68',deletion),{status:409});assert.equal((await db.doc('budgetApprovalRequests/round-test').get()).exists,true);
 deletion.expectedRequests[0].updatedAt=(await db.doc('budgetApprovalRequests/round-test').get()).data().updatedAt;
 const removed=await call('head68',deletion);assert.equal(removed.deletedRequestCount,1);assert.equal((await db.doc('budgetApprovalRequests/round-test').get()).exists,false);
 settings=(await ref.get()).data();assert.equal(settings.budgetActiveRounds.length,1);assert.equal(settings.currentBudgetRoundId,b.id);assert.equal(settings.budgetCeiling,200);
 const current=settings.budgetActiveRounds[0];await db.doc('staffProfiles/'+users.head69.email).update({disabled:true});await assert.rejects(call('head69',save({...current,budgetCeiling:300},current)),{status:403});await call('admin',save({...current,budgetCeiling:300},current));
 const largeBatch=db.batch();for(let i=0;i<MAX_ATOMIC_ROUND_REQUESTS+1;i++)largeBatch.set(db.doc('budgetApprovalRequests/large-'+i),{budgetRoundId:b.id,budgetRoundYear:'2569'});await largeBatch.commit();
 const largeRound=(await ref.get()).data().budgetActiveRounds[0];
 await call('admin',save({...largeRound,budgetCeiling:400},largeRound));
 const latest=(await ref.get()).data().budgetActiveRounds[0];
 await assert.rejects(call('admin',{action:'delete',id:b.id,expectedRound:latest,expectedRequests:[]}),e=>e.status===409&&e.message.includes(String(MAX_ATOMIC_ROUND_REQUESTS)));
 assert.equal((await db.collection('budgetApprovalRequests').where('budgetRoundId','==',b.id).get()).size,MAX_ATOMIC_ROUND_REQUESTS+1);
// The reviewed production round size fits the all-or-nothing path; fixtures only.
 const cleanup=db.batch();for(let i=436;i<MAX_ATOMIC_ROUND_REQUESTS+1;i++)cleanup.delete(db.doc('budgetApprovalRequests/large-'+i));await cleanup.commit();
 const toDelete=await db.collection('budgetApprovalRequests').where('budgetRoundId','==',b.id).get();
 const deleted=await call('admin',{action:'delete',id:b.id,expectedRound:latest,expectedRequests:toDelete.docs.map(doc=>({id:doc.id,updatedAt:doc.data().updatedAt||null}))});
 assert.equal(deleted.deletedRequestCount,436);assert.equal((await db.collection('budgetApprovalRequests').where('budgetRoundId','==',b.id).get()).size,0);
 console.log('Budget rounds: annual permissions, concurrent different-year preservation, stale revision, ceilings, calendar validation, request-year lock, atomic rename/delete and revoked actor passed.');
}finally{await deleteApp(app)}
