import assert from 'node:assert/strict';
const host=process.env.FIRESTORE_EMULATOR_HOST;
assert.match(host||'',/^127\.0\.0\.1:\d+$/,'Local emulator required');
const project='demo-budget-meeting',root=`projects/${project}/databases/(default)/documents`,base=`http://${host}/v1/${root}`;
const grouped=process.env.AUDIT_GROUPED==='1';
const bookings=grouped?'services/rooms/bookings':'meetingRoomBookings',events=grouped?'system/audit/generalEvents':'auditLogs';
const token=(uid,email)=>{const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),now=Math.floor(Date.now()/1000);return `${enc({alg:'none',typ:'JWT'})}.${enc({sub:uid,user_id:uid,email,email_verified:true,aud:project,iss:`https://securetoken.google.com/${project}`,iat:now,exp:now+3600,auth_time:now,firebase:{sign_in_provider:'password',identities:{}}})}.`;};
const actors={member:{uid:'member',email:process.env.AUDIT_TEMPORARY==='1'?'member@example.com':'member@chula.ac.th'},staff:{uid:'staff',email:'staff@chula.ac.th'}};
const val=x=>x instanceof Date?{timestampValue:x.toISOString()}:x===null?{nullValue:null}:typeof x==='string'?{stringValue:x}:typeof x==='boolean'?{booleanValue:x}:typeof x==='number'?{integerValue:String(x)}:Array.isArray(x)?{arrayValue:{values:x.map(val)}}:{mapValue:{fields:fields(x)}};
const fields=x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k,val(v)]));
const write=(path,data,transforms=[])=>({update:{name:`${root}/${path}`,fields:fields(data)},updateTransforms:transforms.map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))});
async function commit(writes,actor='staff',status=200){const r=await fetch(base+':commit',{method:'POST',headers:{Authorization:'Bearer '+(actor==='owner'?'owner':token(actors[actor].uid,actors[actor].email)),'Content-Type':'application/json'},body:JSON.stringify({writes})});const body=await r.text();assert.equal(r.status,status,body);return body;}
async function read(path){const r=await fetch(`${base}/${path}`,{headers:{Authorization:'Bearer owner'}});return r.status===404?null:(await r.json()).fields;}
for(const cohort of ['rooms','audit','identity','personnel']) await commit([write('system/migrations/layout/'+cohort,{activeLayout:grouped?'grouped-v1':'legacy',writesPaused:false})],'owner');
if (grouped) {
 const {MIGRATION_COHORTS}=await import('../../functions/migration-runtime.js');
 await commit([write('system/migrations/control/runtime',{epoch:1,writesPaused:false,layouts:Object.fromEntries(MIGRATION_COHORTS.map(c=>[c,['rooms','audit','identity','personnel'].includes(c)?'grouped-v1':'legacy']))})],'owner');
}
await commit([write((grouped?'personnel/main/legacyProfiles/':'staffProfiles/')+actors.staff.email,{role:'1',allowedPages:['meeting-room-staff']})],'owner');
if(process.env.AUDIT_TEMPORARY==='1') await commit([write((grouped?'identity/main/emailAccess/':'authEmailAccess/')+actors.member.email,{email:actors.member.email,active:true,status:'approved',startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+3600000)})],'owner');
const id='audit-request-'+Date.now(),initial={roomId:'room',roomName:'Room',date:'2027-01-15',startTime:'08:00',endTime:'16:00',requesterEmail:actors.member.email,status:'pending'};
function pair({before=null,status='pending',actor='member',eventId,action,override={}}){const a=actors[actor];const after={...(before||initial),status,lastAuditEventId:eventId,updatedByUid:a.uid,...{statusChangedBy:a.uid},...(status==='approved'?{approvedBy:a.uid,approvalMethod:'staff'}:{})};const event={action:action||(before?'booking.status_updated_by_staff':'booking.created'),entityType:'meetingRoomBooking',entityId:id,before,after,actorUid:a.uid,actorEmail:a.email,actorDisplayName:a.uid,actorRole:actor,source:actor==='staff'?'web_app_staff':'web_app',metadata:{schemaVersion:2},...override};return [write(bookings+'/'+id,after,['updatedAt',...(!before||before.status!==status?['statusChangedAt']:[]),...(status==='approved'?['approvedAt']:[])]),write(events+'/'+eventId,event,['timestamp'])];}
await commit([write(bookings+'/'+id,initial)],'member',403);
const create=pair({eventId:id+'-create'});await commit(create,'member');
const approved=pair({before:initial,status:'approved',actor:'staff',eventId:id+'-approval'});
await commit([approved[0]],'staff',403);assert.equal((await read(bookings+'/'+id)).status.stringValue,'pending');
await commit(pair({before:initial,status:'approved',actor:'staff',eventId:id+'-forged',override:{actorUid:'someone-else'}}),'staff',403);
assert.equal(await read(events+'/'+id+'-forged'),null);
await commit(pair({before:initial,status:'approved',actor:'member',eventId:id+'-unauthorized'}),'member',403);
await commit(pair({before:initial,status:'approved',actor:'staff',eventId:id+'-wrong-action',action:'booking.created'}),'staff',403);
await commit(approved,'staff');assert.equal((await read(bookings+'/'+id)).approvedBy.stringValue,'staff');
await commit(approved,'staff',403); // immutable event and reused approval cannot be replayed as a new write
await commit([write(events+'/'+id+'-approval',{...initial})],'staff',403);
await commit([{delete:`${root}/${bookings}/${id}`}],'staff',403);
const decode=v=>'timestampValue' in v?new Date(v.timestampValue):'stringValue' in v?v.stringValue:'booleanValue' in v?v.booleanValue:'integerValue' in v?Number(v.integerValue):'nullValue' in v?null:Object.fromEntries(Object.entries(v.mapValue?.fields||{}).map(([k,value])=>[k,decode(value)]));
const savedApproval=Object.fromEntries(Object.entries(await read(bookings+'/'+id)).map(([k,v])=>[k,decode(v)]));
const cancellation=pair({before:savedApproval,status:'cancel_requested',actor:'member',eventId:id+'-cancel',action:'booking.cancelled_by_requester'});
const forgedCancellation=structuredClone(cancellation);forgedCancellation[0].update.fields.approvedBy={stringValue:'someone-else'};
await commit(forgedCancellation,'member',403);
await commit(cancellation,'member');assert.equal((await read(bookings+'/'+id)).approvedBy.stringValue,'staff');

const deletion={action:'booking.deleted_by_staff',entityType:'meetingRoomBooking',entityId:id,before:{...initial,status:'cancel_requested'},after:null,actorUid:'staff',actorEmail:actors.staff.email,actorDisplayName:'Staff',actorRole:'staff',source:'web_app_staff',metadata:{schemaVersion:2}};
await commit([{delete:`${root}/${bookings}/${id}`},write(events+'/delete-meetingRoomBooking-'+id,deletion,['timestamp'])]);
assert.equal(await read(bookings+'/'+id),null);assert.ok(await read(events+'/delete-meetingRoomBooking-'+id));
if(process.env.AUDIT_TEMPORARY==='1') {
 await commit([write((grouped?'identity/main/emailAccess/':'authEmailAccess/')+actors.member.email,{email:actors.member.email,active:true,status:'approved',startsAt:new Date(Date.now()-3600000),endsAt:new Date(Date.now()-60000)})],'owner');
 const expired=pair({eventId:id+'-expired'}),newId=id+'-after-expiry';
 expired[0].update.name=root+'/'+bookings+'/'+newId;expired[1].update.fields.entityId={stringValue:newId};
 await commit(expired,'member',403);assert.equal(await read(bookings+'/'+newId),null);
}
console.log(`Atomic audit rules (${grouped?'grouped':'legacy'}): missing/forged audit rollback, member denial, approval identity, immutable events, audited deletion passed.`);
// Exercise the actual scheduler writer, including failure before the commit.
const {createRequire}=await import('node:module');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore,FieldValue}=require('firebase-admin/firestore');
const {recordAutomaticMeetingApproval}=await import('../../functions/audit-events.js');
const app=initializeApp({projectId:project},'audit-scheduler-test'),db=getFirestore(app);
const mapped={collection:name=>db.collection(name==='auditLogs'?events:name)};
const automatic=db.collection(bookings).doc('automatic-'+Date.now());
try{
 await automatic.set(initial);
 await assert.rejects(db.runTransaction(async tx=>{const old=(await tx.get(automatic)).data();recordAutomaticMeetingApproval({create(){throw Error('audit unavailable');},update:(...args)=>tx.update(...args)},mapped,automatic,old,'pending_24_hours',()=>FieldValue.serverTimestamp());}),/audit unavailable/);
 assert.equal((await automatic.get()).data().status,'pending');
 await Promise.all([1,2].map(()=>db.runTransaction(async tx=>{const old=(await tx.get(automatic)).data();if(old.status!=='pending')return;recordAutomaticMeetingApproval(tx,mapped,automatic,old,'pending_24_hours',()=>FieldValue.serverTimestamp());})));
 const approved=(await automatic.get()).data();assert.equal(approved.approvedBy,'system:meeting-auto-approval');
 const logs=await db.collection(events).where('entityId','==',automatic.id).get();assert.equal(logs.size,1);assert.equal(logs.docs[0].data().metadata.reason,'pending_24_hours');
 console.log('Scheduler: audit failure rollback, concurrent job idempotency and named system actor passed.');
}finally{await deleteApp(app);}

// Holiday creation commits the catalog entry and audit event together for admins.
actors.admin = { uid: 'holiday-admin', email: 'holiday-admin@example.com' };
await commit([write((grouped ? 'identity/main/administrators/' : 'systemAdminGrants/') + actors.admin.uid, {
  uid: actors.admin.uid, email: actors.admin.email, active: true
})], 'owner');
const holidayPath = (grouped ? 'services/rooms/holidays/' : 'meetingRoomHolidays/') + id;
const holiday = { date: '2027-01-01', name: 'New Year', updatedByUid: actors.admin.uid, lastAuditEventId: 'holiday-' + id };
await commit([
  write(holidayPath, holiday, ['createdAt', 'updatedAt']),
  write(events + '/holiday-' + id, {
    action: 'meeting_holiday.created', entityType: 'meetingRoomHoliday', entityId: id,
    before: null, after: { date: holiday.date, name: holiday.name },
    actorUid: actors.admin.uid, actorEmail: actors.admin.email, actorDisplayName: 'Admin',
    actorRole: 'staff', source: 'web_app_staff', metadata: { schemaVersion: 2 }
  }, ['timestamp'])
], 'admin');
assert.ok(await read(holidayPath));
console.log('Admin holiday creation with audit passed');
