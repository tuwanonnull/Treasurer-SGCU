import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {startOrganizationFullSite} from './serve-organization-full-site.mjs';
import {mappings} from './database-layout.mjs';
import {createClient,copyPlan} from './firestore-transfer-rest.mjs';
import {buildPlan} from './typed-backup.mjs';
import {freeze,requireDrained,finishCutover,groupedSnapshot,recoveryPlan,applyRecovery,finishRecovery} from './cutover-recovery.mjs';
import {MIGRATION_CONTROL} from '../../functions/migration-runtime.js';
const cutoverState={epoch:1,grouped:false},server=await startOrganizationFullSite({people:true,system:true,cutoverState});
const require=createRequire(new URL('../../functions/package.json',import.meta.url)),{initializeApp,deleteApp}=require('firebase-admin/app'),{getAuth}=require('firebase-admin/auth'),{getFirestore}=require('firebase-admin/firestore');
const project='demo-organization-rehearsal',app=initializeApp({projectId:project}),db=getFirestore(app),auth=getAuth(app),client=await createClient({project});
let browser;const external=[];
const drain=async()=>{await freeze(db);for(let i=0;i<100;i++){try{await requireDrained(db);return;}catch(e){if(!e.message.includes('Workers still active'))throw e;await new Promise(r=>setTimeout(r,100));}}throw Error('Workers did not drain');};
const head='head@chula.ac.th',member='6830000121@student.chula.ac.th';
try{
 for(const [uid,email]of [['head',head],['member',member]]){await auth.createUser({uid,email,password:'Rehearsal-only-4931',emailVerified:true});await db.doc('userProfiles/'+uid).set({uid,email,profileType:'affairs',firstName:uid,lastName:'จำลอง',phone:'0800000000'});await db.doc('staffProfiles/'+email).set({email,positions:[{name:uid==='head'?'เหรัญญิก':'ผู้ช่วยเหรัญญิก',code:uid==='head'?'SGCU69.10.00.01-001':'SGCU69.10.01.04-001',academicYear:'2569'}],role:uid==='head'?'0':'1',headAcademicYears:uid==='head'?['2569']:[]});}
 await db.doc('newsItems/fixture').set({title:'before',status:'published'});await db.doc('downloadDocuments/fixture').set({title:'remove after switch',status:'published'});await db.doc(MIGRATION_CONTROL).set({epoch:1,writesPaused:false});
 browser=await chromium.launch({headless:true});
 const open=async()=>{const context=await browser.newContext(),page=await context.newPage();page.setDefaultTimeout(20000);await page.route('**/*',route=>{if(new URL(route.request().url()).hostname==='127.0.0.1')return route.continue();external.push(route.request().url());return route.abort();});await page.goto('http://127.0.0.1:4293/?meetingEmulator=1#login');await page.waitForFunction(()=>!!window.sgcuAuth?.signInWithEmailAndPassword);await page.evaluate(async()=>{const a=window.sgcuAuth;await a.signInWithEmailAndPassword(a.auth,'head@chula.ac.th','Rehearsal-only-4931');});await page.waitForFunction(()=>window.sgcuLoginProfileState?.isComplete&&!window.sgcuLoginProfileState?.isLoading);return page;};
 const old=await open(),offline=await open();
 await old.evaluate(async member=>{const f=window.sgcuFirestore;window.pendingStore=window.sgcuStaffYearStore(f);window.pendingRef=f.doc(f.db,window.sgcuPeopleLayout.collection('staffProfiles'),member);await pendingStore.getDocFromServer(pendingRef);},member);
 await offline.evaluate(async()=>{const sdk=await import('/vendor/firebase-firestore.js'),f=window.sgcuFirestore;await sdk.disableNetwork(f.db);window.queuedWrite='pending';f.updateDoc(f.doc(f.db,'newsItems','fixture'),{title:'queued legacy overwrite'}).then(()=>window.queuedWrite='accepted',e=>window.queuedWrite=e.code);});
 await drain();
 assert.equal(await old.evaluate(async()=>{try{const f=window.sgcuFirestore;await f.updateDoc(f.doc(f.db,'newsItems','fixture'),{title:'frozen'});return 'accepted';}catch(e){return e.code;}}),'permission-denied');
 const roots=[...new Set(mappings.map(r=>r.source.split('/')[0]))],backup=await client.exportRoots(roots),plan=buildPlan(backup,{targetProject:project});await copyPlan(client,plan);cutoverState.epoch=await finishCutover(client,db,backup,plan);cutoverState.grouped=true;
 const stale=old.waitForResponse(r=>r.url().endsWith('/staffYears')&&r.request().method()==='POST');await old.evaluate(async()=>{try{await pendingStore.updateDoc(pendingRef,{nick:'old tab'});}catch{return; }throw Error('Old tab unexpectedly accepted');});assert.equal((await stale).status(),409);
 await offline.evaluate(async()=>{const sdk=await import('/vendor/firebase-firestore.js');await sdk.enableNetwork(window.sgcuFirestore.db);});await offline.waitForFunction(()=>window.queuedWrite!=='pending');assert.equal(await offline.evaluate(()=>window.queuedWrite),'permission-denied');
 const fresh=await open();assert.equal(await fresh.evaluate(()=>SGCU_APP_CONFIG.firestore.layoutEpoch),2);
 const accepted=fresh.waitForResponse(r=>r.url().endsWith('/staffYears')&&r.request().method()==='POST');await fresh.evaluate(async member=>{const f=window.sgcuFirestore,s=window.sgcuStaffYearStore(f),r=f.doc(f.db,window.sgcuPeopleLayout.collection('staffProfiles'),member);await s.getDocFromServer(r);await s.updateDoc(r,{nick:'new tab'});await f.updateDoc(f.doc(f.db,window.sgcuContentLayout.collection('newsItems'),'fixture'),{title:'after switch'});await f.deleteDoc(f.doc(f.db,window.sgcuContentLayout.collection('downloadDocuments'),'fixture'));await f.setDoc(f.doc(f.db,window.sgcuContentLayout.collection('newsItems'),'new'),{title:'new after switch',status:'published'});},member);assert.equal((await accepted).status(),200);
 await drain();const recovery=recoveryPlan(backup,await groupedSnapshot(client));await applyRecovery(client,db,recovery);cutoverState.epoch=await finishRecovery(client,db,recovery);
 assert.equal((await db.doc('newsItems/fixture').get()).data().title,'after switch');assert(!(await db.doc('downloadDocuments/fixture').get()).exists);assert((await db.doc('newsItems/new').get()).exists);assert.equal((await db.doc('staffProfiles/'+member).get()).data().nick,'new tab');
 assert.equal(await old.evaluate(async()=>{try{const f=window.sgcuFirestore;await f.updateDoc(f.doc(f.db,'newsItems','fixture'),{title:'old tab after rollback'});return 'accepted';}catch(e){return e.code;}}),'permission-denied');
 const rolled=await open();assert.equal(await rolled.evaluate(()=>SGCU_APP_CONFIG.firestore.layoutEpoch),3);await rolled.evaluate(async()=>{const f=window.sgcuFirestore;await f.updateDoc(f.doc(f.db,window.sgcuContentLayout.collection('newsItems'),'fixture'),{title:'working after rollback'});});assert.equal((await db.doc('content/main/news/fixture').get()).data().title,'working after rollback');assert.equal(external.length,0);
 const result={realSdkOfflineWriteDenied:true,oldTabHttp:409,freshTabHttp:200,freezeNativeWritesDenied:true,postSwitchCreateUpdateDeletePreserved:true,oldPathsRemainDeniedAfterRollback:true,compatibleReleaseEpoch:3,externalRequests:0,productionWrites:0};await writeFile('.local/cutover-rehearsal/browser-result.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{await browser?.close();await new Promise(r=>server.close(r));await deleteApp(app);}
