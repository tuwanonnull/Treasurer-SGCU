import {systemDatabase,SYSTEM_COHORTS} from '../../functions/system-layout.js';
const system=process.argv.includes('--system');
import {peopleDatabase} from '../../functions/people-layout.js';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {startOrganizationFullSite} from './serve-organization-full-site.mjs';
const people=process.argv.includes('--people');
const services=process.argv.includes('--services');
const servicePath=key=>services?({budgetApprovalSettings:'services/budget/settings',budgetApprovalRequests:'services/budget/requests'})[key]:key;
const groupOne=process.argv.includes('--group-one');
const mobileSession=groupOne||process.argv.includes('--mobile-session');
const server=await startOrganizationFullSite({services,people,system});
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app'),{getAuth}=require('firebase-admin/auth'),{getFirestore,FieldValue}=require('firebase-admin/firestore');
const app=initializeApp({projectId:'demo-organization-rehearsal'}),rawDb=getFirestore(app),auth=getAuth(app);
if(people)for(const cohort of ['identity','personnel'])await rawDb.doc('system/migrations/layout/'+cohort).set({activeLayout:'grouped-v1',writesPaused:false});
if(system)for(const cohort of SYSTEM_COHORTS)await rawDb.doc('system/migrations/layout/'+cohort).set({activeLayout:'grouped-v1',writesPaused:false});
const baseDb=people?await peopleDatabase(rawDb):rawDb;
const db=system?await systemDatabase(baseDb):baseDb;
let browser,page;const errors=[],external=[];
try{
 for(const uid of ['member','outsider']){
  await auth.createUser({uid,email:(uid==='member'?'6830000021':'6830000121')+'@student.chula.ac.th',password:'Rehearsal-only-4931',emailVerified:true});
  await db.doc('userProfiles/'+uid).set({uid,email:(uid==='member'?'6830000021':'6830000121')+'@student.chula.ac.th',profileType:'student',nickname:'จำลอง',studentId:uid==='member'?'6830000021':'6830000121',faculty:'วิศวกรรมศาสตร์',year:'2',lineId:'test-fixture',firstName:uid,lastName:'จำลอง',phone:'0800000000'});
 }
 await db.doc('system/migrations/layout/organizations').set({activeLayout:'grouped-v1',writesPaused:false});
 await db.doc('system/migrations/layout/content').set({activeLayout:'grouped-v1',writesPaused:false});
 await db.doc('organizations/main/catalog/club').set({name:'องค์กรทดสอบ',group:'ชมรม',code:'CLUB01',academicYear:'2569',status:'active'});
 await db.doc('organizations/main/representativeApplications/approved-member').set({applicantUid:'member',applicantEmail:'6830000021@student.chula.ac.th',academicYear:'2569',organizationId:'club',organizationType:'ชมรม',organizationName:'องค์กรทดสอบ',requestType:'organization_representative',representativeRole:'president',createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp(),status:'approved'});
 await db.doc(servicePath('budgetApprovalSettings')+'/global').set({budgetActiveRounds:[{id:'round69',year:'2569',deadline:'2099-12-31',roundNo:'1'}]});
 if(services)for(const cohort of ['borrowing','rooms','budget'])await db.doc('system/migrations/layout/'+cohort).set({activeLayout:'grouped-v1',writesPaused:false});
 if(groupOne||services){
  for(const [uid,role] of [['head','0'],['limited','1']]){
   const staffEmail=services&&uid==='head'?'6830000221@student.chula.ac.th':uid+'@chula.ac.th';
   await auth.createUser({uid,email:staffEmail,password:'Rehearsal-only-4931',emailVerified:true});
   await db.doc('userProfiles/'+uid).set({uid,email:staffEmail,profileType:services?'student':'affairs',...(services?{nickname:'จำลอง',studentId:'6830000221',faculty:'วิศวกรรมศาสตร์',year:'2',lineId:'fixture'}:{}),firstName:uid,lastName:'จำลอง',phone:'0800000000'});
   await db.doc('staffProfiles/'+staffEmail).set({email:staffEmail,role,...(people&&uid==='head'?{positions:[{name:'เหรัญญิก',code:'SGCU69.10.00.01-001',academicYear:'2569'}]}:{}),headAcademicYears:uid==='head'?['2569']:[],budgetAcademicYears:uid==='head'?['2569']:[],borrowAcademicYears:uid==='head'?['2569']:[],allowedPages:uid==='head'?[]:['meeting-room-staff']});
  }
 }
 await mkdir('.local/organization-rehearsal',{recursive:true});
 browser=await chromium.launch({headless:true});const context=await browser.newContext(mobileSession?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1440,height:1000}});page=await context.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{if(new URL(route.request().url()).hostname==='127.0.0.1')return route.continue();external.push(route.request().url());return route.abort();});
 await page.addInitScript(()=>localStorage.setItem('sgcu_user_profile_by_email_v1',JSON.stringify(Object.fromEntries(['member','outsider'].map(uid=>[(uid==='member'?'6830000021':'6830000121')+'@student.chula.ac.th',{profileType:'student',nickname:'จำลอง',studentId:uid==='member'?'6830000021':'6830000121',faculty:'วิศวกรรมศาสตร์',year:'2',lineId:'test-fixture',firstName:uid,lastName:'จำลอง',phone:'0800000000'}])))));
 await page.goto('http://127.0.0.1:4293/?meetingEmulator=1#login');
 await page.waitForFunction(()=>!!window.sgcuAuth?.signInWithEmailAndPassword);
 const signIn=async uid=>{await page.evaluate(async uid=>{const a=window.sgcuAuth;await a.signInWithEmailAndPassword(a.auth,(uid==='member'?'6830000021':'6830000121')+'@student.chula.ac.th','Rehearsal-only-4931');},uid);await page.waitForFunction(uid=>window.sgcuLoginProfileState?.authEmail===(uid==='member'?'6830000021':'6830000121')+'@student.chula.ac.th'&&window.sgcuLoginProfileState?.isComplete&&!window.sgcuLoginProfileState?.isLoading,uid);if(uid==='member')await page.waitForFunction(()=>isNavPageVisible('budget-approval-request'));};
 const navigate=async (hash,target=page)=>{
  await target.evaluate(hash=>{location.hash=hash;},hash);
  await target.waitForFunction(hash=>document.querySelector(`section[data-page="${hash}"]`)?.classList.contains('active')||document.getElementById('globalConsentModal')?.getAttribute('aria-hidden')==='false'||!isNavPageVisible(hash),hash);
  if(await target.locator('#globalConsentModal').getAttribute('aria-hidden')==='false'){
   await target.locator('#globalConsentRules').check();await target.locator('#globalConsentPdpa').check();await target.locator('#globalConsentConfirm').click();
   await expect(target.locator('#globalConsentModal')).toHaveAttribute('aria-hidden','true');
  }
 };
 await signIn('member');await navigate('budget-approval-request');
 await expect(page.locator('section[data-page="budget-approval-request"]')).toHaveClass(/active/);
 await expect(page.locator('#budgetApprovalSubmitBtn')).toBeEnabled();
 await expect(page.locator('#budgetOrgDept')).toHaveValue('องค์กรทดสอบ');
 await navigate('login');await navigate('budget-approval-request');
 await expect(page.locator('#budgetApprovalSubmitBtn')).toBeEnabled();
 await page.evaluate(async()=>{const a=window.sgcuAuth;await a.signOut(a.auth);});
 await signIn('outsider');await navigate('budget-approval-request');
 await expect(page.locator('#budgetApprovalSubmitBtn')).toBeDisabled();
 await expect(page.locator('section[data-page="budget-approval-request"]')).not.toHaveClass(/active/);
 await page.waitForFunction(()=>!isNavPageVisible('budget-approval-request'));
 await page.evaluate(async()=>{const a=window.sgcuAuth;await a.signOut(a.auth);});
 await signIn('member');await navigate('budget-approval-request');
 await expect(page.locator('#budgetApprovalSubmitBtn')).toBeEnabled();
 await page.locator('#budgetRequestRoundSelect').selectOption('round69');
 for(const [name,value] of Object.entries({budgetProjectName:'ทดสอบเว็บเต็มระบบ',budgetProjectDescription:'ตรวจการเปลี่ยนบัญชีและส่งงบ',budgetActivityLocation:'สถานที่จำลอง',budgetPrepStartDate:'2026-12-11',budgetOperationEndDate:'2026-12-12',budgetStudentOperators:'5',budgetStudentParticipants:'10',budgetEstimatedExpense:'100'}))await page.locator('#'+name).fill(value);
 const responsePromise=page.waitForResponse(r=>r.url()==='http://127.0.0.1:5003/demo-organization-rehearsal/asia-southeast1/budgetRequests'&&r.request().method()==='POST');
 await page.locator('#budgetApprovalSubmitBtn').click();
 const response=await responsePromise;assert.equal(response.status(),200);
 await expect(page.getByText('ส่งคำขออนุมัติงบประมาณเรียบร้อยแล้ว',{exact:true})).toBeVisible();
 const requests=await db.collection(servicePath('budgetApprovalRequests')).get();assert.equal(requests.size,1);
 assert.equal(requests.docs[0].data().representative.applicationId,'approved-member');
 assert.equal(requests.docs[0].data().requester.uid,'member');
 const sessionChecks={};
 if(services){const {testServiceBrowser}=await import('./test-services-browser-workflows.mjs');Object.assign(sessionChecks,await testServiceBrowser({page,db,navigate}));}
 if(mobileSession){
  await page.locator('.mobile-bottom-role[data-mobile-bottom-nav="general"] [data-page="home"]').tap();
  await expect(page.locator('section[data-page="home"]')).toHaveClass(/active/);
  await page.locator('#hamburgerBtn').tap();
  await expect(page.locator('#mobileMenu')).toHaveAttribute('aria-hidden','false');
  const link=page.locator('#mobileMenu [data-page="budget-approval-request"]');
  const group=link.locator('xpath=ancestor::details');
  if(await group.getAttribute('open')===null)await group.locator('summary').tap();
  await link.tap();
  await expect(page.locator('section[data-page="budget-approval-request"]')).toHaveClass(/active/);
  await expect(page.locator('#mobileMenu')).toHaveAttribute('aria-hidden','true');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  sessionChecks.touchNavigation=true;
  await page.locator('#budgetProjectName').fill('ร่างที่เปิดค้างบนมือถือ');
  await page.screenshot({path:'.local/organization-rehearsal/full-site-mobile-draft.png',fullPage:true});
  const token=await page.evaluate(()=>window.sgcuAuth.auth.currentUser.getIdToken());
  const tab=await page.context().newPage();tab.setDefaultTimeout(15000);
  tab.on('pageerror',error=>errors.push(error.message));
  await tab.route('**/*',route=>{if(new URL(route.request().url()).hostname==='127.0.0.1')return route.continue();external.push(route.request().url());return route.abort();});
  await tab.goto('http://127.0.0.1:4293/?meetingEmulator=1#'+(groupOne?'budget-approval-request':'login'));
  await tab.waitForFunction(()=>window.sgcuAuth?.auth?.currentUser?.uid==='member'&&window.sgcuLoginProfileState?.isComplete&&!window.sgcuLoginProfileState?.isLoading&&isNavPageVisible('budget-approval-request'));
  if(!groupOne)await navigate('budget-approval-request',tab);
  await expect(tab.locator('section[data-page="budget-approval-request"]')).toHaveClass(/active/);
  await expect(tab.locator('#budgetApprovalSubmitBtn')).toBeEnabled();
  if(groupOne){
   sessionChecks.initialDeepLink=true;
   const refreshed=await tab.evaluate(async()=>{const a=window.sgcuAuth;await a.auth.currentUser.getIdToken(true);const f=window.sgcuFirestore;return (await f.getDocs(f.query(f.collection(f.db,'organizations/main/representativeApplications'),f.where('applicantUid','==',a.auth.currentUser.uid)))).size;});
   assert.equal(refreshed,1);sessionChecks.forcedTokenRefresh=true;
  }
  const before=requests.docs[0].updateTime;
  await db.doc('organizations/main/representativeApplications/approved-member').update({status:'pending',updatedAt:FieldValue.serverTimestamp()});
  for(const target of [page,tab]){
   await expect(target.locator('#budgetApprovalSubmitBtn')).toBeDisabled();
   await expect(target.locator('section[data-page="budget-approval-request"]')).not.toHaveClass(/active/);
   await target.waitForFunction(()=>!isNavPageVisible('budget-approval-request'));
  }
  const denied=await page.evaluate(async token=>{const response=await fetch('http://127.0.0.1:5003/demo-organization-rehearsal/asia-southeast1/budgetRequests',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action:'create',data:{budgetRoundYear:'2569',budgetRoundId:'round69',organizationId:'club',organizationType:'ชมรม',organizationName:'องค์กรทดสอบ',projectName:'ส่งจากแท็บค้าง',estimatedExpense:100}})});await response.text();return response.status;},token);
  assert.equal(denied,403);assert.equal((await db.collection(servicePath('budgetApprovalRequests')).get()).size,1);
  assert(before.isEqual((await requests.docs[0].ref.get()).updateTime));
  sessionChecks.liveRevocationBothTabs=true;sessionChecks.staleTabHttpDenied=denied;
  await tab.evaluate(async()=>{const a=window.sgcuAuth;await a.signOut(a.auth);});
  await page.waitForFunction(()=>window.sgcuAuth?.auth?.currentUser===null&&window.sgcuLoginProfileState?.isAuthenticated===false);
  await expect(page.locator('#budgetApprovalSubmitBtn')).toBeDisabled();
  sessionChecks.crossTabSignOut=true;
  await page.screenshot({path:'.local/organization-rehearsal/full-site-mobile-signed-out.png',fullPage:true});
  await tab.close();
  if(groupOne){
   await navigate('news');await expect(page.locator('section[data-page="news"]')).toHaveClass(/active/);
   await navigate('org-representative-approval-staff');await expect(page.locator('section[data-page="org-representative-approval-staff"]')).not.toHaveClass(/active/);
   sessionChecks.anonymousGuard=true;
   const staffSignIn=async uid=>{
    await page.evaluate(async uid=>{const a=window.sgcuAuth;await a.signInWithEmailAndPassword(a.auth,uid+'@chula.ac.th','Rehearsal-only-4931');},uid);
    await page.waitForFunction(()=>window.sgcuCurrentUserHasStaffAccess===true&&window.sgcuLoginProfileState?.isComplete&&!window.sgcuLoginProfileState?.isLoading);
    await navigate('login');await page.locator('#login-mobile-nav [data-account-mobile-mode]').tap();
    await page.waitForFunction(()=>staffViewMode==='staff');
   };
   await staffSignIn('head');
   await navigate('org-representative-approval-staff');
   await expect(page.locator('section[data-page="org-representative-approval-staff"]')).toHaveClass(/active/);
   await expect(page.locator('#orgRepresentativeOverviewBody')).toContainText('องค์กรทดสอบ');
   await page.locator('#orgRepresentativeOverviewBody').getByText('องค์กรทดสอบ',{exact:true}).click();
   await page.locator('[data-role="org-representative-status-select"][data-org-representative-id="approved-member"]:visible').selectOption('approved');
   await expect.poll(async()=>(await db.doc('organizations/main/representativeApplications/approved-member').get()).data().status).toBe('approved');
   // Close the application dialog before checking the other pilot pages.
   await page.locator('#staffApprovalDetailClose').click();
   for(const route of ['staff-directory-staff','content-news-staff','content-documents-staff']){
    await navigate(route);await expect(page.locator(`section[data-page="${route}"]`)).toHaveClass(/active/);
   }
   sessionChecks.headPilotPages=true;sessionChecks.headApproval=true;
   await page.evaluate(async()=>{const a=window.sgcuAuth;await a.signOut(a.auth);});
   await staffSignIn('limited');
   await navigate('org-representative-approval-staff');
   await expect(page.locator('section[data-page="org-representative-approval-staff"]')).not.toHaveClass(/active/);
   const denied=await page.evaluate(async()=>{const f=window.sgcuFirestore;try{await f.updateDoc(f.doc(f.db,'organizations/main/representativeApplications/approved-member'),{status:'pending'});return false;}catch(error){return error.code==='permission-denied';}});
   assert(denied);sessionChecks.nonHeadApprovalDenied=true;
  }
 }
 if(system){const {testSystemBrowser}=await import('./test-system-browser-workflows.mjs');Object.assign(sessionChecks,await testSystemBrowser({page,db,rawDb}));}
 if(people){const {testPeopleBrowser}=await import('./test-people-browser-workflows.mjs');Object.assign(sessionChecks,await testPeopleBrowser({page,db,rawDb,navigate}));}
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const result={scope:'built full site with real bootstrap/navigation and Firebase SDK; local config/endpoint rewrites; SDK sign-in',memberAccess:true,outsiderAfterAccountSwitchDenied:true,memberRelogin:true,directBrowserHttpSubmit:true,...((mobileSession||services)?{sessionChecks}:{}),externalRequests:external.length,productionWrites:0};
 await page.screenshot({path:mobileSession?'.local/organization-rehearsal/full-site-mobile.png':'.local/organization-rehearsal/full-site.png',fullPage:true});
 await writeFile(system?'.local/system-rehearsal/browser-result.json':people?'.local/people-rehearsal/browser-result.json':services?'.local/services-rehearsal/browser-result.json':groupOne?'.local/organization-rehearsal/group-one-result.json':mobileSession?'.local/organization-rehearsal/full-site-mobile-result.json':'.local/organization-rehearsal/full-site-result.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}catch(error){await page?.screenshot({path:'.local/organization-rehearsal/full-site-failure.png',fullPage:true});console.log(JSON.stringify({state:await page?.evaluate(()=>({profile:window.sgcuLoginProfileState,rep:typeof currentRepresentativeApprovalState==='undefined'?null:currentRepresentativeApprovalState})),errors,external,body:(await page?.locator('body').innerText())?.slice(-2500)}));throw error;}
finally{await browser?.close();await new Promise(resolve=>server.close(resolve));await deleteApp(app);}
