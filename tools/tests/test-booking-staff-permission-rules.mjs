import assert from 'node:assert/strict';
const host=process.env.FIRESTORE_EMULATOR_HOST;
assert.match(host||'',/^127\.0\.0\.1:\d+$/,'Local emulator required');
const project='demo-budget-meeting',root=`projects/${project}/databases/(default)/documents`,base=`http://${host}/v1/${root}`;
const grouped=process.env.AUDIT_GROUPED==='1';
const bookings=grouped?'services/rooms/bookings':'meetingRoomBookings',events=grouped?'system/audit/generalEvents':'auditLogs';
const token=(uid,email)=>{const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),now=Math.floor(Date.now()/1000);return `${enc({alg:'none',typ:'JWT'})}.${enc({sub:uid,user_id:uid,email,email_verified:true,aud:project,iss:`https://securetoken.google.com/${project}`,iat:now,exp:now+3600,auth_time:now,firebase:{sign_in_provider:'password',identities:{}}})}.`;};
const actors={member:{uid:'member',email:process.env.AUDIT_TEMPORARY==='1'?'member@example.com':'member@chula.ac.th'},staff:{uid:'staff',email:process.env.STAFF_TEMPORARY==='1'?'staff@example.test':'staff@chula.ac.th'}};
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

if(process.env.STAFF_TEMPORARY==='1') await commit([write((grouped?'identity/main/emailAccess/':'authEmailAccess/')+actors.staff.email,{email:actors.staff.email,active:true,status:'approved',startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+3600000)})],'owner');
const id='staff-status-'+Date.now();
const before={roomId:'room',roomName:'Room',date:'2027-01-15',startTime:'08:00',endTime:'16:00',requesterEmail:actors.member.email,status:'pending'};
await commit([write(bookings+'/'+id,before)],'owner');
const after={...before,status:'approved',lastAuditEventId:id,updatedByUid:actors.staff.uid,statusChangedBy:actors.staff.uid,approvedBy:actors.staff.uid,approvalMethod:'staff'};
const event={action:'booking.status_updated_by_staff',entityType:'meetingRoomBooking',entityId:id,before,after,actorUid:actors.staff.uid,actorEmail:actors.staff.email,actorDisplayName:'Staff',actorRole:'staff',source:'web_app_staff',metadata:{schemaVersion:2}};
await commit([write(bookings+'/'+id,after,['updatedAt','statusChangedAt','approvedAt']),write(events+'/'+id,event,['timestamp'])]);
console.log('Staff approval and audit commit passed: '+actors.staff.email);
let sequence=0;
async function attempt(actor,expected=200,overrides={},status='approved') {
 const key=id+'-'+(++sequence),a=actors[actor];
 const next={...after,status,lastAuditEventId:key,updatedByUid:a.uid,statusChangedBy:a.uid,approvedBy:a.uid};
 if(status!=='approved') {delete next.approvedBy;delete next.approvalMethod;}
 await commit([write(bookings+'/'+key,before)],'owner');
 const log={...event,entityId:key,after:next,actorUid:a.uid,actorEmail:a.email,...overrides};
 await commit([write(bookings+'/'+key,next,['updatedAt','statusChangedAt',...(status==='approved'?['approvedAt']:[])]),write(events+'/'+key,log,['timestamp'])],actor,expected);
 if(expected!==200) {assert.equal((await read(bookings+'/'+key)).status.stringValue,'pending');assert.equal(await read(events+'/'+key),null);}
}
await attempt('staff',200,{},'rejected');
await attempt('staff',403,{actorUid:'forged'});
await attempt('member',403);
actors.admin={uid:'room-admin',email:'room-admin@example.test'};
await commit([write((grouped?'identity/main/administrators/':'systemAdminGrants/')+actors.admin.uid,{...actors.admin,active:true})],'owner');
await attempt('admin');
const profilePath=(grouped?'personnel/main/legacyProfiles/':'staffProfiles/')+actors.staff.email;
await commit([write(profilePath,{role:'1',retentionNoActivePositions:true})],'owner');
await attempt('staff',403);
await commit([write(profilePath,{role:'1',retentionAccessExpiresAt:new Date(Date.now()-60000)})],'owner');
await attempt('staff',403);
await commit([{delete:root+'/'+profilePath}],'owner');
await attempt('staff',403);
if(process.env.STAFF_TEMPORARY==='1') {
 await commit([write(profilePath,{role:'1'})],'owner');
 const accessPath=(grouped?'identity/main/emailAccess/':'authEmailAccess/')+actors.staff.email;
 for(const grant of [{active:false,endsAt:new Date(Date.now()+60000)},{active:true,endsAt:new Date(Date.now()-60000)}]) {
  await commit([write(accessPath,{email:actors.staff.email,status:'approved',startsAt:new Date(Date.now()-3600000),...grant})],'owner');
  await attempt('staff',403);
 }
}
console.log('Staff permissions: rejection/admin allowed; nonstaff, forged actor, inactive/missing/expired profile and invalid grants denied atomically.');
