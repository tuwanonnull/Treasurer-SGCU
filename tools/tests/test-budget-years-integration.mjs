import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mutateBudgetRequest} from '../../functions/budget-requests.js';
const host=process.env.FIRESTORE_EMULATOR_HOST;if(!/^127\.0\.0\.1:\d+$/.test(host||''))throw Error('Local emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url)),{initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore,FieldValue}=require('firebase-admin/firestore');
const project='demo-budget-meeting',app=initializeApp({projectId:project}),db=getFirestore(app);
const users=Object.fromEntries(['first','colleague','otherorg','otherYear'].map(uid=>[uid,{uid,email:uid+'@chula.ac.th',emailVerified:true}]));
const auth={verifyIdToken:async uid=>({...users[uid],email_verified:true}),getUser:async uid=>users[uid]},options={db,auth,timestamp:()=>FieldValue.serverTimestamp(),now:()=>Date.parse('2026-07-01')};
const call=(uid,input)=>mutateBudgetRequest('Bearer '+uid,input,options);
const data={budgetRoundYear:'2569',budgetRoundId:'round69',organizationType:'club',organizationName:'A',organizationId:'org-a',projectName:'Project',estimatedExpense:100,studentOperators:2,studentParticipants:10};
try{
 await db.doc('budgetApprovalSettings/global').set({budgetActiveRounds:[{id:'round69',year:'2569',roundNo:'1',deadline:'2026-12-31'}]});
 for(const [uid,u] of Object.entries(users))await db.doc('organizationRepresentativeApplications/budget-'+uid).set({applicantEmail:u.email,applicantUid:uid,status:'approved',academicYear:uid==='otherYear'?'2568':'2569',organizationId:uid==='otherorg'?'org-b':'org-a',organizationType:'club',organizationName:uid==='otherorg'?'B':'A'});
 const created=await call('first',{action:'create',data});const ref=db.doc('budgetApprovalRequests/'+created.id);
 const initial=(await ref.get()).data();
 await call('colleague',{action:'update',id:created.id,expectedUpdatedAt:initial.updatedAt,data:{projectName:'Shared edit',approvedAmount:999,status:'approved'}});
 const shared=(await ref.get()).data();assert.equal(shared.projectName,'Shared edit');assert.equal(shared.requesterEmail,users.first.email);assert.equal(shared.status,'pending');assert.equal(shared.approvedAmount,undefined);
 await assert.rejects(call('first',{action:'update',id:created.id,expectedUpdatedAt:initial.updatedAt,data:{projectName:'stale'}}),{status:409});
 for(const uid of ['otherorg','otherYear'])await assert.rejects(call(uid,{action:'update',id:created.id,expectedUpdatedAt:shared.updatedAt,data:{projectName:'forged'}}),{status:403});
 await assert.rejects(call('colleague',{action:'update',id:created.id,expectedUpdatedAt:shared.updatedAt,data:{budgetRoundYear:'2568'}}),{status:400});
 await db.doc('organizationRepresentativeApplications/budget-colleague').update({status:'rejected'});
 await assert.rejects(call('colleague',{action:'delete',id:created.id,expectedUpdatedAt:shared.updatedAt}),{status:403});
 await db.doc('organizationRepresentativeApplications/budget-colleague').update({status:'approved'});
 await call('colleague',{action:'delete',id:created.id,expectedUpdatedAt:shared.updatedAt});assert.equal((await ref.get()).exists,false);
 await assert.rejects(mutateBudgetRequest('Bearer first',{action:'create',data},{...options,now:()=>Date.parse('2027-01-01')}),{status:403});
 console.log('Budget service: same-organization shared edits/deletes, other organization/year denial, approval forgery, stale edits, revoked representative and closed round passed.');
}finally{await deleteApp(app)}
