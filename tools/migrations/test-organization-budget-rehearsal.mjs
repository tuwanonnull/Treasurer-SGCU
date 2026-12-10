import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {mutateBudgetRequest} from '../../functions/budget-requests.js';
const host=process.env.FIRESTORE_EMULATOR_HOST;
if(!/^127\.0\.0\.1:\d+$/.test(host||''))throw Error('Local emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const app=initializeApp({projectId:'demo-organization-rehearsal'}),db=getFirestore(app);
const uid='budget-member',email=uid+'@chula.ac.th';
const auth={verifyIdToken:async()=>({uid,email,email_verified:true}),getUser:async()=>({uid,email,emailVerified:true})};
const options={db,auth,timestamp:()=>FieldValue.serverTimestamp(),now:()=>Date.parse('2026-07-01')};
const call=input=>mutateBudgetRequest('Bearer synthetic-user',input,options);
const data={budgetRoundYear:'2569',budgetRoundId:'round69',organizationType:'club',organizationName:'A',organizationId:'org-a',projectName:'Project',estimatedExpense:100};
const representative={applicantUid:uid,applicantEmail:email,status:'approved',academicYear:'2569',organizationId:'org-a',organizationType:'club',organizationName:'A'};
const marker=db.doc('system/migrations/layout/organizations');
const old=db.doc('organizationRepresentativeApplications/budget-member');
const target=db.doc('organizations/main/representativeApplications/budget-member');
const setLayout=(activeLayout,writesPaused=false)=>marker.set({activeLayout,writesPaused});
let checks=0;
const denied=async(input,status)=>{await assert.rejects(call(input),{status});checks++;};
const create={action:'create',data};
try {
 await marker.delete();
 await db.doc('budgetApprovalSettings/global').set({budgetActiveRounds:[{id:'round69',year:'2569',deadline:'2026-12-31'}]});
 await old.set(representative);
 const initial=await call(create);checks++;
 const request=db.doc('budgetApprovalRequests/'+initial.id);
 const original=(await request.get()).data();
 const update={action:'update',id:initial.id,expectedUpdatedAt:original.updatedAt,data:{projectName:'Edited'}};
 const remove={action:'delete',id:initial.id,expectedUpdatedAt:original.updatedAt};
 const auditCount=async()=> (await db.collection('budgetRequestAudit').get()).size;
 const before=await auditCount();
 for(const layout of ['legacy','grouped-v1']){
  await setLayout(layout,true);
  for(const input of [create,update,remove])await denied(input,503);
 }
 assert.equal(await auditCount(),before);assert.deepEqual((await request.get()).data(),original);checks+=2;
 await setLayout('grouped-v1');
 // Legacy approval is deliberately still present; missing target must not fall back.
 await target.delete();await denied(create,403);
 await target.set({...representative,revoked:true,active:false});
 for(const input of [create,update,remove])await denied(input,403);
 for(const patch of [{academicYear:'2568'},{organizationId:'other-org'},{applicantUid:'other-user'},{status:'rejected'}]){
  await target.set({...representative,...patch});await denied(create,403);
 }
 await target.set(representative);await old.set({...representative,status:'rejected'});
 const grouped=await call(create);checks++;
 await call(update);checks++;
 const updated=(await request.get()).data();assert.equal(updated.projectName,'Edited');checks++;
 await call({...remove,expectedUpdatedAt:updated.updatedAt});assert.equal((await request.get()).exists,false);checks++;
 // Invalid control state must fail closed, without a new request or audit.
 const groupedRef=db.doc('budgetApprovalRequests/'+grouped.id),groupedData=(await groupedRef.get()).data();
 for(const invalid of [{activeLayout:'unknown',writesPaused:false},{activeLayout:'grouped-v1',writesPaused:'false'},{}]){
  await marker.set(invalid);await denied(create,503);
 }
 // Switching back reads only legacy authority; it does not merge grants across layouts.
 await setLayout('legacy');await denied(create,403);
 assert.deepEqual((await groupedRef.get()).data(),groupedData);checks++;
 const result={scope:'actual budget service with Admin SDK and synthetic Auth',checks,backend:'passed',productionWrites:0};
 await writeFile('.local/organization-rehearsal/budget-result.json',JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result));
} finally {await deleteApp(app);}
