import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createBudgetRequestHandler} from '../../functions/budget-requests-http.js';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {createClient} from './firestore-transfer-rest.mjs';
import {startOrganizationPreview} from './serve-organization-rehearsal.mjs';
const sdkMode=process.argv.includes('--browser-sdk');
const runtimeMode=sdkMode||process.argv.includes('--functions-runtime');
if(runtimeMode&&(process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9103'||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8301'||process.env.GCLOUD_PROJECT!=='demo-organization-rehearsal'))throw Error('Expected isolated Auth/Firestore demo emulators');
if(runtimeMode)for(const name of ['budget-requests-cloud.js','budget-requests-http.js','budget-requests.js','organization-layout.js','service-layout.js','system-admin-access.js'])assert.equal(await readFile('.local/budget-runtime-rehearsal/functions/'+name,'utf8'),await readFile('functions/'+name,'utf8'),'Runtime source is stale: rerun prepare-budget-runtime-rehearsal.mjs');
const client=await createClient({project:'demo-organization-rehearsal'});
const encode=v=>Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:typeof v==='boolean'?{booleanValue:v}:typeof v==='object'?{mapValue:{fields:fields(v)}}:{stringValue:String(v)};
const fields=v=>Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]));
const set=(p,v)=>client.commit([{update:{name:client.database+'/documents/'+p,fields:fields(v)}}]);
await set('system/migrations/layout/organizations',{activeLayout:'grouped-v1',writesPaused:false});
await set('staffProfiles/head@chula.ac.th',{email:'head@chula.ac.th',role:'0',headAcademicYears:['2568','2569']});
await set('organizations/main/catalog/club',{name:'องค์กรทดสอบ',group:'ชมรม',code:'CLUB01',academicYear:'2569',status:'active'});

await set('budgetApprovalSettings/global',{budgetActiveRounds:[{id:'round69',year:'2569',deadline:'2099-12-31',roundNo:'1'}]});
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore,FieldValue}=require('firebase-admin/firestore');
const app=initializeApp({projectId:'demo-organization-rehearsal'}),db=getFirestore(app);
const user={uid:'member',email:'member@chula.ac.th',emailVerified:true};
// Synthetic authentication only: this rehearsal does not verify Google signatures.
const auth={verifyIdToken:async token=>{const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url'));if(claims.sub!=='member'||claims.aud!=='demo-organization-rehearsal'||claims.email!==user.email||claims.exp<=Date.now()/1000)throw Error('Invalid fixture token');return {...claims,uid:claims.sub};},getUser:async uid=>{assert.equal(uid,user.uid);return user;}};
const tokens={};
const emulatorAuth=runtimeMode?require('firebase-admin/auth').getAuth(app):null;
if(runtimeMode){
 for(const uid of ['member','head','outsider']){
  const email=uid+'@chula.ac.th',password='Rehearsal-only-4931';
  await emulatorAuth.createUser({uid,email,password,emailVerified:true});
  const response=await fetch('http://127.0.0.1:9103/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=emulator-only',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
  assert.equal(response.status,200);tokens[uid]=(await response.json()).idToken;assert(tokens[uid]);
 }
}
const server=await startOrganizationPreview({browserSdk:sdkMode,budgetHttp:runtimeMode,budgetHandler:runtimeMode?null:createBudgetRequestHandler(()=>({auth,db,timestamp:()=>FieldValue.serverTimestamp(),now:()=>Date.parse('2026-12-10')}))});
const endpoint='http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/budgetRequests';
const httpResults=[];
const runtimeChecks={};
const sdkChecks={};
const budget=()=>page.evaluate(async endpoint=>{const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await window.sgcuAuth.auth.currentUser.getIdToken()},body:JSON.stringify({action:'create',data:{budgetRoundYear:'2569',budgetRoundId:'round69',organizationId:'club',organizationType:'ชมรม',organizationName:'องค์กรทดสอบ',projectName:'โครงการจำลอง',estimatedExpense:100}})});return response.status;},endpoint);
let browser,page;
const errors=[],externalRequests=[];
const applications=()=>client.exportRoots(['organizations']).then(b=>b.payload.documents.filter(d=>d.path.startsWith('organizations/main/representativeApplications/')));
try{
 await mkdir('.local/organization-rehearsal',{recursive:true});
 browser=await chromium.launch({headless:true});page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(12000);
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack);});
 await page.route('**/*',async route=>{if(route.request().url()===endpoint){const response=await route.fetch({url:runtimeMode?'http://127.0.0.1:5003/demo-organization-rehearsal/asia-southeast1/budgetRequests':'http://127.0.0.1:4292/budgetRequests'});httpResults.push({status:response.status(),body:await response.json()});return route.fulfill({response});}if(new URL(route.request().url()).hostname==='127.0.0.1')return route.continue();externalRequests.push(route.request().url());return route.abort();});
 if(runtimeMode&&!sdkMode)await page.addInitScript(token=>{window.__organizationRehearsalAuthToken=token;},tokens.member);
 await page.addInitScript(()=>localStorage.setItem('sgcu_user_profile_by_email_v1',JSON.stringify({'member@chula.ac.th':{profileType:'affairs',firstName:'ผู้สมัคร',lastName:'จำลอง',phone:'0800000000'}})));
 await page.goto('http://127.0.0.1:4292/?role=member&page=applicant&budgetHttp=1#budget-approval-request');
 await expect(page.locator('#budgetRepresentativeStatusCaption')).not.toContainText('กำลังตรวจสอบ');
 await expect(page.locator('#budgetRepresentativeApplyBtn')).toBeEnabled();
 await page.locator('#budgetRepresentativeApplyBtn').click();
 await page.locator('#budgetRepresentativeOrgType').selectOption({label:'ชมรม'});
 await page.locator('#budgetRepresentativeOrgDept').selectOption({label:'องค์กรทดสอบ'});
 await page.locator('#budgetRepresentativeRole').selectOption({label:'ประธาน'});
 await page.locator('#budgetRepresentativeSubmitBtn').click();
 await expect.poll(async()=>(await applications()).length).toBe(1);
 const application=(await applications())[0];
 assert.equal(application.fields.applicantUid.stringValue,'member');assert.equal(application.fields.status.stringValue,'pending');assert.equal(application.fields.academicYear.stringValue,'2569');
 assert.equal((await client.exportRoots(['organizationRepresentativeApplications'])).payload.documents.length,0);
 await page.screenshot({path:'.local/organization-rehearsal/applicant.png',fullPage:true,animations:'disabled'});

 assert.equal(await budget(),403);
 const own=await page.evaluate(async()=>{const f=window.sgcuFirestore;const docs=await f.getDocs(f.query(f.collection(f.db,'organizations/main/representativeApplications'),f.where('applicantUid','==','member')));return docs.size;});assert.equal(own,1);
 await expect(page.locator('#budgetRepresentativeApplicationModal')).toHaveAttribute('aria-hidden','true');
 await page.setViewportSize({width:390,height:844});
 await page.locator('#budgetRepresentativeApplyBtn').click();
 await page.screenshot({path:'.local/organization-rehearsal/applicant-mobile.png',fullPage:true,animations:'disabled'});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 const head=await browser.newPage();head.setDefaultTimeout(12000);head.on('pageerror',e=>errors.push(e.message));
 await head.route('**/*',route=>{if(new URL(route.request().url()).hostname==='127.0.0.1')return route.continue();externalRequests.push(route.request().url());return route.abort();});
 if(runtimeMode&&!sdkMode)await head.addInitScript(token=>{window.__organizationRehearsalAuthToken=token;},tokens.head);
 await head.goto('http://127.0.0.1:4292/?role=head#org-representative-approval-staff');
 await expect(head.locator('#orgRepresentativeOverviewBody')).toContainText('รออนุมัติ 1 คน');
 await head.locator('#orgRepresentativeOverviewBody').getByText('องค์กรทดสอบ',{exact:true}).click();
 const id=application.path.split('/').at(-1);
 await head.locator(`[data-role="org-representative-status-select"][data-org-representative-id="${id}"]:visible`).selectOption('approved');
 await expect.poll(async()=>(await applications())[0].fields.status.stringValue).toBe('approved');
 await page.locator('#budgetRepresentativeApplicationClose').click();
 await page.setViewportSize({width:1440,height:1000});
 await expect(page.locator('#budgetApprovalSubmitBtn')).toBeEnabled();
 await expect(page.locator('#budgetOrgType')).toHaveValue('ชมรม');
 await expect(page.locator('#budgetOrgDept')).toHaveValue('องค์กรทดสอบ');
 await page.locator('#budgetRequestRoundSelect').selectOption('round69');
 for(const [name,value] of Object.entries({budgetProjectName:'โครงการผ่าน HTTP',budgetProjectDescription:'รายละเอียดการทดสอบ',budgetActivityLocation:'สถานที่จำลอง',budgetPrepStartDate:'2026-12-11',budgetOperationEndDate:'2026-12-12',budgetStudentOperators:'5',budgetStudentParticipants:'10',budgetEstimatedExpense:'100'}))await page.locator('#'+name).fill(value);
 await page.locator('#budgetApprovalSubmitBtn').click();
 await expect.poll(()=>httpResults.filter(r=>r.status===200).length).toBe(1);
 const created=httpResults.find(r=>r.status===200).body;assert(created.id);
 await expect(page.getByText('ส่งคำขออนุมัติงบประมาณเรียบร้อยแล้ว',{exact:true})).toBeVisible();
 assert.equal((await db.doc('budgetApprovalRequests/'+created.id).get()).data().projectName,'โครงการผ่าน HTTP');
 assert.equal((await db.doc('budgetApprovalRequests/'+created.id).get()).data().representative.applicationId,id);
 if(sdkMode){
  assert.equal(await page.evaluate(async id=>{const f=window.sgcuFirestore;const snap=await f.getDoc(f.doc(f.db,'budgetApprovalRequests',id));return snap.data().updatedAt instanceof f.Timestamp;},created.id),true);
  await page.locator(`[data-budget-edit-id="${created.id}"]`).click();
  await page.locator('#budgetProjectName').fill('แก้ไขผ่าน SDK');
  await page.locator('#budgetApprovalSubmitBtn').click();
  await expect.poll(()=>httpResults.filter(r=>r.status===200).length).toBe(2);
  await expect(page.getByText('บันทึกการแก้ไขคำขอเรียบร้อยแล้ว',{exact:true})).toBeVisible();
  assert.equal((await db.doc('budgetApprovalRequests/'+created.id).get()).data().projectName,'แก้ไขผ่าน SDK');
  sdkChecks.timestampUpdate=true;
  await page.locator(`[data-budget-edit-id="${created.id}"]`).click();
  await db.doc('budgetApprovalRequests/'+created.id).update({projectName:'แก้ไขจากอีกแท็บ',updatedAt:FieldValue.serverTimestamp()});
  await page.locator('#budgetProjectName').fill('ข้อมูลจากฟอร์มเก่า');
  await page.locator('#budgetApprovalSubmitBtn').click();
  await expect.poll(()=>httpResults.filter(r=>r.status===409).length).toBe(1);
  assert.equal((await db.doc('budgetApprovalRequests/'+created.id).get()).data().projectName,'แก้ไขจากอีกแท็บ');
  sdkChecks.staleUpdateDenied=true;
 }
 if(runtimeMode){
  const before=(await db.doc('budgetApprovalRequests/'+created.id).get()).updateTime;
  await set('system/migrations/layout/organizations',{activeLayout:'grouped-v1',writesPaused:true});
  assert.equal(await budget(),503);runtimeChecks.freezeDenied=true;
  await set('system/migrations/layout/organizations',{activeLayout:'grouped-v1',writesPaused:false});
  await emulatorAuth.updateUser('member',{disabled:true});
  assert.equal(await budget(),401);runtimeChecks.disabledAccountDenied=true;
  await emulatorAuth.updateUser('member',{disabled:false,emailVerified:false});
  assert.equal(await budget(),403);runtimeChecks.unverifiedAccountDenied=true;
  await emulatorAuth.updateUser('member',{emailVerified:true});
  assert(before.isEqual((await db.doc('budgetApprovalRequests/'+created.id).get()).updateTime));
  const actualEndpoint='http://127.0.0.1:5003/demo-organization-rehearsal/asia-southeast1/budgetRequests';
  for(const [label,options,status] of [
   ['preflight',{method:'OPTIONS',headers:{Origin:'http://127.0.0.1:4292','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type'}},204],
   ['method',{method:'GET'},405],
   ['missingToken',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'},401],
   ['invalidToken',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer invalid'},body:'{}'},401]
  ]){
   const response=await fetch(actualEndpoint,{...options,signal:AbortSignal.timeout(15000)});
   assert.equal(response.status,status,label);await response.text();runtimeChecks[label]=status;
   if(label==='preflight')assert.equal(response.headers.get('access-control-allow-origin'),'http://127.0.0.1:4292');
  }
 }
 await expect(head.locator('#orgRepresentativeOverviewBody')).toContainText('อนุมัติแล้ว 1 คน');
 head.on('dialog',dialog=>dialog.accept());
 await head.locator(`[data-role="org-representative-status-select"][data-org-representative-id="${id}"]:visible`).selectOption('pending');
 await expect.poll(async()=>(await applications())[0].fields.status.stringValue).toBe('pending');
 assert.equal(await budget(),403);
 const outsider=await browser.newPage();outsider.setDefaultTimeout(12000);outsider.on('pageerror',e=>errors.push(e.message));
 await outsider.route('**/*',route=>{if(new URL(route.request().url()).hostname==='127.0.0.1')return route.continue();externalRequests.push(route.request().url());return route.abort();});
 if(runtimeMode&&!sdkMode)await outsider.addInitScript(token=>{window.__organizationRehearsalAuthToken=token;},tokens.outsider);
 await outsider.goto('http://127.0.0.1:4292/?role=outsider&page=applicant#budget-approval-request');
 await outsider.waitForFunction(()=>window.sgcuAuth?.auth?.currentUser?.uid==='outsider'&&!!window.sgcuFirestore);
 const denied=await outsider.evaluate(async path=>{try{const f=window.sgcuFirestore;await f.getDoc(f.doc(f.db,path));return false;}catch(e){return e.code==='permission-denied'||/403/.test(e.message);}},application.path);assert(denied);
 const outsiderCount=await outsider.evaluate(async()=>{const f=window.sgcuFirestore;return (await f.getDocs(f.query(f.collection(f.db,'organizations/main/representativeApplications'),f.where('applicantUid','==','outsider')))).size;});assert.equal(outsiderCount,0);
 assert.equal((await db.collection('budgetApprovalRequests').get()).size,1);
 assert.deepEqual(errors,[]);assert.deepEqual(externalRequests,[]);
 const result={scope:sdkMode?'actual Firebase browser SDK 10.12.2 Auth/Firestore with Functions runtime; isolated module shell':runtimeMode?'actual applicant/head UI, Functions runtime and Admin Auth against local Auth emulator; Firestore REST bridge':'actual applicant/head UI and budget submit through shared Cloud Function HTTP handler; synthetic Auth, REST bridge, local Node HTTP adapter',application:'passed',ownerOnly:'passed',pendingBudgetDenied:true,approvedBudgetCreated:true,revokedBudgetDenied:true,httpStatuses:httpResults.map(r=>r.status),...(runtimeMode?{runtimeChecks}:{}),...(sdkMode?{sdkChecks}:{}),productionWrites:0,externalRequests:0};
 await writeFile(sdkMode?'.local/organization-rehearsal/applicant-sdk-result.json':runtimeMode?'.local/organization-rehearsal/applicant-runtime-result.json':'.local/organization-rehearsal/applicant-result.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}catch(error){await page?.screenshot({path:'.local/organization-rehearsal/applicant-failure.png',fullPage:true,animations:'disabled'});console.log((await page?.locator('body').innerText())?.slice(-4000));throw error;}
finally{await browser?.close();await new Promise(r=>server.close(r));await deleteApp(app);}
