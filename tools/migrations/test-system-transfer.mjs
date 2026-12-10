import {MIGRATION_CONTROL,MIGRATION_LEASES} from '../../functions/migration-runtime.js';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {SYSTEM_PATHS,SYSTEM_COHORTS,systemDatabase} from '../../functions/system-layout.js';
import {consumePushQuota,savePushSubscription} from '../../functions/push-limits.js';
import {sweepVisitorDetails} from '../../functions/retention-service.js';
import {createClient,copyPlan,verifyPlan,assertSourceUnchanged} from './firestore-transfer-rest.mjs';
import {buildPlan} from './typed-backup.mjs';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8305')throw Error('Dedicated demo emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url)),{initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
const project='demo-system-transfer';process.env.GCLOUD_PROJECT=project;
const app=initializeApp({projectId:project}),raw=getFirestore(app),old=await systemDatabase(raw);
const marker=(c,activeLayout,writesPaused=false)=>raw.doc('system/migrations/layout/'+c).set({activeLayout,writesPaused});
try{
 if(process.argv.includes('--managed'))await raw.doc(MIGRATION_CONTROL).set({epoch:1,writesPaused:false});
 for(const key of Object.keys(SYSTEM_PATHS))await raw.doc(key+'/fixture').set({fixture:true,retentionHold:true,createdAt:new Date('2020-01-01'),total:42});
 await raw.doc('retentionSettings/policy').set({mode:'enabled',legacyStartedAt:new Date('2020-01-01')});
 const parent='site_daily_unique_visitors/2020-01-01',child=parent+'/browsers/expired';
 await raw.doc(parent).set({total:9,lastBrowserId:'expired'});await raw.doc(child).set({createdAt:new Date('2020-01-01')});
 await raw.doc('site_page_visitors/home/unique/2020-01-01').set({total:3,lastBrowserId:'expired'});
 await raw.doc('site_page_visitors/home/unique/2020-01-01/browsers/expired').set({createdAt:new Date('2020-01-01')});
 await raw.doc('site_page_visitors/home/days/2020-01-01').set({total:7});
 await raw.doc('site_page_visitors/home/browsers/held').set({createdAt:new Date('2020-01-01'),retentionHold:true});
 const now=Date.now();await consumePushQuota(old,'quota','test',now);await consumePushQuota(old,'quota','test',now);
 const client=await createClient({project}),backup=await client.exportRoots(Object.keys(SYSTEM_PATHS)),counts={};
 for(const c of SYSTEM_COHORTS){await marker(c,'legacy',true);const plan=buildPlan(backup,{targetProject:project,cohort:c});await copyPlan(client,plan,{stopAfter:1});await copyPlan(client,plan);assert.equal((await copyPlan(client,plan)).copied,0);counts[c]=(await verifyPlan(client,plan)).verified;}
 for(const c of SYSTEM_COHORTS)await marker(c,'grouped-v1');
 const db=await systemDatabase(raw);
 await assert.rejects(old.doc('appSettings/fixture').update({fixture:false}),{status:503});
 await consumePushQuota(db,'quota','test',now);await assert.rejects(consumePushQuota(db,'quota','test',now),/rate-limited/);
 for(let i=0;i<9;i++)await savePushSubscription(db,'devices','device'+i,{active:false},new Date());
 const last=await Promise.allSettled([9,10].map(i=>savePushSubscription(db,'devices','device'+i,{active:false},new Date())));assert.equal(last.filter(r=>r.status==='fulfilled').length,1);assert.equal((await db.collection('pushSubscriptions').where('uid','==','devices').get()).size,10);
 await assert.rejects(savePushSubscription(db,'outsider','device0',{active:false},new Date()),/subscription-owner-conflict/);
 for(const c of SYSTEM_COHORTS){await marker(c,'grouped-v1',true);await assert.rejects(systemDatabase(raw),{status:503});await assert.rejects(db.doc('appSettings/fixture').update({fixture:false}),{status:503});await marker(c,'grouped-v1');}
 const preview=await sweepVisitorDetails(db,{preview:true});assert.equal(preview.candidates,2);
 const swept=await sweepVisitorDetails(db);assert.equal(swept.deleted,2);
 assert.equal((await db.doc(parent).get()).data().total,9);assert(!Object.hasOwn((await db.doc(parent).get()).data(),'lastBrowserId'));
 assert((await raw.doc(child).get()).exists);assert.equal((await db.doc('site_page_visitors/home/days/2020-01-01').get()).data().total,7);
 assert((await db.doc('site_page_visitors/home/browsers/held').get()).exists);
 assert((await db.doc('retentionCursors/visitorBrowsers-grouped-v1').get()).exists);
 // Actual scheduled handlers, with external delivery made impossible.
 const webpush=require('web-push'),keys=webpush.generateVAPIDKeys();process.env.WEB_PUSH_VAPID_PUBLIC_KEY=keys.publicKey;process.env.WEB_PUSH_VAPID_PRIVATE_KEY=keys.privateKey;process.env.WEB_PUSH_VAPID_SUBJECT='mailto:fixture@example.invalid';webpush.sendNotification=()=>{throw Error('External push forbidden');};
 const {sendMeetingReminders,syncStaffAccounts,expireRetainedData,projectLiveBackup}=await import('../../functions/index.js');
 if(process.argv.includes('--managed')){await raw.doc(MIGRATION_CONTROL).update({writesPaused:true});for(const job of [sendMeetingReminders,syncStaffAccounts,expireRetainedData,projectLiveBackup])await assert.rejects(job.run({}),{status:503});await raw.doc(MIGRATION_CONTROL).update({writesPaused:false});}
 const booking={requesterProfileType:'personnel',requesterEmail:'fixture@example.invalid',status:'pending',createdAt:new Date(Date.now()-2*86400000),startAt:new Date(Date.now()+55*60000).toISOString(),roomName:'จำลอง'};
 await raw.doc('system/migrations/layout/rooms').set({activeLayout:'grouped-v1',writesPaused:false});await raw.doc('services/rooms/bookings/scheduler').set(booking);
 await marker('notifications','grouped-v1',true);await assert.rejects(sendMeetingReminders.run({}),{status:503});await marker('notifications','grouped-v1');
 await sendMeetingReminders.run({});const events=(await db.collection('pushNotificationEvents').get()).size;assert.equal(events,3);await sendMeetingReminders.run({});assert.equal((await db.collection('pushNotificationEvents').get()).size,events);
 await marker('migration-state','grouped-v1',true);await assert.rejects(syncStaffAccounts.run({}),{status:503});await marker('migration-state','grouped-v1');await syncStaffAccounts.run({});assert((await db.doc('staffAccountSyncState/source').get()).exists);
 await marker('retention','grouped-v1',true);await assert.rejects(expireRetainedData.run({}),{status:503});await marker('retention','grouped-v1');await expireRetainedData.run({});assert((await db.doc('retentionRuns/latest').get()).exists);
 assert((await raw.collection(MIGRATION_LEASES).get()).empty);
 await assertSourceUnchanged(client,backup);
 const restored=await createClient({project:'demo-system-restored'}),restore=buildPlan(backup,{targetProject:restored.project,mode:'restore'});await copyPlan(restored,restore);assert.equal((await verifyPlan(restored,restore)).verified,backup.payload.documents.length);
 const result={documents:counts,copyResumeRestore:true,quotaPreserved:true,concurrentDeviceLimit:true,ownership:true,freezeAllCohorts:true,visitorIdentifiersDeleted:2,totalsPreserved:true,inactiveSourceUnchanged:true,actualSchedulers:['reminders','staffSync','retention'],managedLeases:process.argv.includes('--managed'),duplicateEventsPrevented:true,productionWrites:0};await writeFile('.local/system-rehearsal/transfer-result.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{await deleteApp(app);}
