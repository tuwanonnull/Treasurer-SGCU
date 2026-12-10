import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8302'||process.env.GCLOUD_PROJECT!=='demo-budget-meeting')throw Error('Dedicated demo emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
process.env.GCLOUD_PROJECT='demo-services-scheduler';
const app=initializeApp({projectId:'demo-services-scheduler'}),db=getFirestore(app);
const webpush=require('web-push'),keys=webpush.generateVAPIDKeys();
process.env.WEB_PUSH_VAPID_SUBJECT='mailto:fixture@example.invalid';
process.env.WEB_PUSH_VAPID_PUBLIC_KEY=keys.publicKey;process.env.WEB_PUSH_VAPID_PRIVATE_KEY=keys.privateKey;
// No external delivery is allowed in this test, even if an unexpected subscription exists.
webpush.sendNotification=()=>{throw Error('External push forbidden in rehearsal');};
const {sendMeetingReminders}=await import('../../functions/index.js');
const marker=db.doc('system/migrations/layout/rooms');
try{
 assert.equal((await db.collection('pushSubscriptions').get()).size,0);
 const old=db.doc('meetingRoomBookings/scheduler'),active=db.doc('services/rooms/bookings/scheduler');
 const data={requesterProfileType:'personnel',requesterEmail:'fixture@example.invalid',status:'pending',createdAt:new Date(Date.now()-2*86400000),startAt:new Date(Date.now()+55*60000).toISOString(),roomName:'จำลอง'};
 await old.set(data);await active.set(data);
 await marker.set({activeLayout:'grouped-v1',writesPaused:true});
 await assert.rejects(sendMeetingReminders.run({}),{status:503});
 assert.equal((await active.get()).data().status,'pending');
 await marker.set({activeLayout:'grouped-v1',writesPaused:false});await sendMeetingReminders.run({});
 assert.equal((await active.get()).data().status,'approved');assert.equal((await old.get()).data().status,'pending');
 const events=(await db.collection('pushNotificationEvents').get()).size;assert.equal(events,2);
 await sendMeetingReminders.run({});assert.equal((await db.collection('pushNotificationEvents').get()).size,events);
 await marker.set({activeLayout:'legacy',writesPaused:false});await sendMeetingReminders.run({});assert.equal((await old.get()).data().status,'approved');
 console.log('Actual scheduled handler: freeze, active layout auto-approval, reminder event, deduplication and legacy selection passed; no external pushes.');
}finally{await deleteApp(app);}
