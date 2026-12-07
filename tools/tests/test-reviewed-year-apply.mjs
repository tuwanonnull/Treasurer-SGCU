import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {applyReviewedYears} from '../release/apply-reviewed-years.mjs';
import {prepareReviewedYearPatch} from '../release/year-repair-plan.mjs';
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Local emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
const app=initializeApp({projectId:'demo-budget-meeting'}),db=getFirestore(app);
try{
 const data={status:'closed'},ids=['reviewed-year-a','reviewed-year-b'];
 for(const id of ids)await db.doc('budgetMeetings/'+id).set(data);
 const plan={mode:'reviewed-not-applied',productionWritesPerformed:false,patches:ids.map(id=>prepareReviewedYearPatch({collection:'budgetMeetings',id,academicYear:'2569',evidence:'user-confirmed-test'},data))};
 assert.equal((await applyReviewedYears(db,plan)).applied,0);
 assert.equal((await db.doc('budgetMeetings/'+ids[0]).get()).data().academicYear,undefined);
 await db.doc('budgetMeetings/'+ids[1]).update({status:'active'});
 await assert.rejects(applyReviewedYears(db,plan,{apply:true}),/changed/);
 assert.equal((await db.doc('budgetMeetings/'+ids[0]).get()).data().academicYear,undefined);
 await db.doc('budgetMeetings/'+ids[1]).set(data);
 assert.equal((await applyReviewedYears(db,plan,{apply:true})).applied,2);
 for(const id of ids)assert.equal((await db.doc('budgetMeetings/'+id).get()).data().academicYear,'2569');
 assert.equal((await applyReviewedYears(db,plan,{apply:true})).alreadyApplied,true);
 const audits=await db.collection('staffYearAudit').where('action','==','apply-reviewed-academic-years').get();
 assert.equal(audits.size,1);assert.equal(audits.docs[0].data().patches[0].before.academicYearPresent,false);
 console.log('Reviewed year apply: dry-run, stale-document whole-batch rollback, atomic apply, before-state audit and idempotence passed.');
}finally{await deleteApp(app);}
