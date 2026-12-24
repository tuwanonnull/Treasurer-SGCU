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
 await db.doc('system/migrations/layout/audit').set({activeLayout:'grouped-v1',writesPaused:false});
 await marker.set({activeLayout:'grouped-v1',writesPaused:true});
 await assert.rejects(sendMeetingReminders.run({}),{status:503});
 assert.equal((await active.get()).data().status,'pending');
 await marker.set({activeLayout:'grouped-v1',writesPaused:false});await sendMeetingReminders.run({});
 assert.equal((await active.get()).data().status,'approved');assert.equal((await old.get()).data().status,'pending');
 const approval=(await active.get()).data();
 const auditEvents=db.collection('system/audit/generalEvents');
 const event=(await auditEvents.doc(approval.lastAuditEventId).get()).data();
 assert.equal(event.action,'booking.auto_approved');
 assert.equal(event.entityId,active.id);
 assert.equal(event.metadata.reason,'pending_24_hours');
 assert.equal(event.before.status,'pending');
 assert.equal(event.after.status,'approved');
 assert.equal((await db.collection('auditLogs').get()).size,0);
 const events=(await db.collection('pushNotificationEvents').get()).size;assert.equal(events,2);
 await sendMeetingReminders.run({});assert.equal((await db.collection('pushNotificationEvents').get()).size,events);
 // Exercise multiple pages and change two due bookings after the query, before revalidation.
 const bookings=active.parent;
 const batch=db.batch();
 const later=new Date(Date.now()+86400000).toISOString();
 for(let i=0;i<201;i++){
   batch.set(bookings.doc('future-'+i),{...data,status:'approved',startAt:later});
   batch.set(bookings.doc('student-'+i),{...data,requesterProfileType:'student'});
 }
 for(const id of ['a-cancel','a-move','z-due'])batch.set(bookings.doc(id),{...data,status:'approved'});
 batch.set(bookings.doc('z-pending'),{...data,startAt:later});
 await batch.commit();
 const {Query,Transaction}=require('firebase-admin/firestore');
 const queryGet=Query.prototype.get,txGet=Transaction.prototype.get;
 const reread=[];
 let changed=false;
 try{
   Query.prototype.get=async function(...args){
     const page=await queryGet.apply(this,args);
     if(!changed && page.docs.some(doc=>doc.ref.path===bookings.doc('a-cancel').path)){
       changed=true;
       await bookings.doc('a-cancel').update({status:'cancelled'});
       await bookings.doc('a-move').update({startAt:later});
     }
     return page;
   };
   Transaction.prototype.get=function(ref,...args){
     if(ref.parent?.path===bookings.path)reread.push(ref.id);
     return txGet.call(this,ref,...args);
   };
   await sendMeetingReminders.run({});
 }finally{
   Query.prototype.get=queryGet;
   Transaction.prototype.get=txGet;
 }
 assert.equal(changed,true);
 assert.deepEqual(reread.sort(),['a-cancel','a-move','scheduler','z-due','z-pending']);
 assert.equal((await bookings.doc('z-pending').get()).data().status,'approved');
 assert.equal((await db.collection('pushNotificationEvents').get()).size,events+2);
 await sendMeetingReminders.run({});
 assert.equal((await db.collection('pushNotificationEvents').get()).size,events+2);
 await marker.set({activeLayout:'legacy',writesPaused:false});await sendMeetingReminders.run({});assert.equal((await old.get()).data().status,'approved');
 console.log('Actual scheduled handler: freeze, active layout auto-approval, reminder event, deduplication and legacy selection passed; no external pushes.');
}finally{await deleteApp(app);}
