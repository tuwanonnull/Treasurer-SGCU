import assert from 'node:assert/strict';
import {expect} from '@playwright/test';
export async function testPeopleBrowser({page,db,rawDb,navigate}){
 const email='6830000121@student.chula.ac.th',requestId='people-browser-application';
 await db.doc('staffApplications/'+requestId).set({applicantEmail:email,applicantUid:'outsider',academicYear:'2569',status:'pending'});
 const position={name:'ผู้ช่วยเหรัญญิก',code:'SGCU69.10.01.04-001',academicYear:'2569',yy:'01',zz:'04',allowedPages:['borrow-assets-staff'],sourceApplicationId:requestId};
 assert.equal(await page.evaluate(()=>window.sgcuAuth.auth.currentUser.uid),'limited');
 const mutate=async()=>page.evaluate(async({email,position,requestId})=>{
  const f=window.sgcuFirestore,s=window.sgcuStaffYearStore(f),profile=f.doc(f.db,window.sgcuPeopleLayout.collection('staffProfiles'),email),request=f.doc(f.db,window.sgcuPeopleLayout.collection('staffApplications'),requestId);
  await s.getDocFromServer(profile);await s.getDocFromServer(request);
  const batch=s.writeBatch(f.db);batch.set(profile,{email,positions:[position]});batch.update(request,{status:'approved',approvedPositionCode:position.code});await batch.commit();
 },{email,position,requestId});
 const forbidden=page.waitForResponse(r=>r.url().endsWith('/staffYears')&&r.request().method()==='POST');
 await assert.rejects(mutate());assert.equal((await forbidden).status(),403);
 assert(!(await db.doc('staffProfiles/'+email).get()).exists);
 await page.evaluate(async()=>{const a=window.sgcuAuth;await a.signInWithEmailAndPassword(a.auth,'head@chula.ac.th','Rehearsal-only-4931');});
 await page.waitForFunction(()=>window.sgcuAuth.auth.currentUser?.uid==='head'&&window.sgcuLoginProfileState?.authEmail==='head@chula.ac.th'&&window.sgcuLoginProfileState?.isComplete&&!window.sgcuLoginProfileState?.isLoading);
 const accepted=page.waitForResponse(r=>r.url().endsWith('/staffYears')&&r.request().method()==='POST');
 await mutate();assert.equal((await accepted).status(),200);
 assert.equal((await db.doc('staffApplications/'+requestId).get()).data().status,'approved');
 assert.equal((await db.doc('staffProfiles/'+email).get()).data().positions.length,1);
 await expect.poll(async()=>(await db.doc('staffAccounts/outsider').get()).data()?.positionCount).toBe(1);
 assert.equal((await rawDb.collection('personnel/main/staffAccounts/outsider/assignments').get()).size,1);
 assert(!(await rawDb.doc('staffProfiles/'+email).get()).exists);
 // Native client writes still fail; the production transport must route grouped paths through staffYears.
 assert.equal(await page.evaluate(async email=>{const f=window.sgcuFirestore;try{await f.updateDoc(f.doc(f.db,window.sgcuPeopleLayout.collection('staffProfiles'),email),{role:'0'});return false;}catch(e){return e.code==='permission-denied';}},email),true);
 await page.evaluate(async email=>{const f=window.sgcuFirestore,s=window.sgcuStaffYearStore(f),ref=f.doc(f.db,window.sgcuPeopleLayout.collection('staffProfiles'),email);await s.getDocFromServer(ref);await s.updateDoc(ref,{positions:[]});},email);
 await expect.poll(async()=>(await db.doc('staffAccounts/outsider').get()).data()?.positionCount).toBe(0);
 const assignments=(await rawDb.collection('personnel/main/staffAccounts/outsider/assignments').get()).docs;assert.equal(assignments[0].data().assignmentState,'removed');
 assert((await db.doc('userProfiles/outsider').get()).exists);
 // Saving a user-owned profile uses the grouped identity path.
 await page.evaluate(async()=>{const f=window.sgcuFirestore;await f.updateDoc(f.doc(f.db,window.sgcuPeopleLayout.collection('userProfiles'),'head'),{firstName:'ปรับชื่อจำลอง'});});
 assert.equal((await rawDb.doc('identity/main/users/head').get()).data().firstName,'ปรับชื่อจำลอง');
 assert(!(await rawDb.doc('userProfiles/head').get()).exists);
 return {staffTransportHttp403And200:true,atomicApproval:true,syncAssignments:true,revocationAndTombstone:true,nativePrivilegeWriteDenied:true,userProfileGroupedWrite:true};
}
