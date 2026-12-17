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
for(const cohort of ['rooms','audit','identity','personnel','organizations']) await commit([write('system/migrations/layout/'+cohort,{activeLayout:grouped?'grouped-v1':'legacy',writesPaused:false})],'owner');
{
 const {MIGRATION_COHORTS}=await import('../../functions/migration-runtime.js');
 await commit([write('system/migrations/control/runtime',{epoch:1,writesPaused:false,layouts:Object.fromEntries(MIGRATION_COHORTS.map(c=>[c,grouped && ['rooms','audit','identity','personnel','organizations'].includes(c)?'grouped-v1':'legacy']))})],'owner');
}
await commit([write((grouped?'personnel/main/legacyProfiles/':'staffProfiles/')+actors.staff.email,{role:'1',allowedPages:['meeting-room-staff']})],'owner');
if(process.env.AUDIT_TEMPORARY==='1') await commit([write((grouped?'identity/main/emailAccess/':'authEmailAccess/')+actors.member.email,{email:actors.member.email,active:true,status:'approved',startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+3600000)})],'owner');

const applications=grouped?'personnel/main/staffApplications':'staffApplications';
const representatives=grouped?'organizations/main/representativeApplications':'organizationRepresentativeApplications';
for (const collection of [applications, representatives]) {
 const id='application-'+Date.now();
 const payload={applicantUid:actors.member.uid,applicantEmail:actors.member.email,status:'pending',academicYear:'2569'};
 const event={action:'staff.application.create',entityType:'staffApplication',entityId:id,before:null,after:payload,actorUid:actors.member.uid,actorEmail:actors.member.email,actorRole:'member',source:'web_app',metadata:{schemaVersion:2}};
 const writes=[write(collection+'/'+id,payload,['createdAt','updatedAt'])];
 if(collection===applications)writes.push(write(events+'/'+id,event,['timestamp']));
 await commit(writes,'member');
 const own=await fetch(base+'/'+collection+'/'+id,{headers:{Authorization:'Bearer '+token(actors.member.uid,actors.member.email)}});
 assert.equal(own.status,200,await own.text());
 for(const override of [{applicantUid:'someone-else'},{applicantEmail:'someone@chula.ac.th'},{status:'approved'},{academicYear:'invalid'}]) {
  await commit([write(collection+'/'+id+'-forged',{...payload,...override})],'member',403);
 }
}
if(process.env.AUDIT_TEMPORARY==='1') {
 const grantPath=(grouped?'identity/main/emailAccess/':'authEmailAccess/')+actors.member.email;
 await commit([write(grantPath,{email:actors.member.email,active:true,status:'approved',startsAt:new Date(Date.now()-3600000),endsAt:new Date(Date.now()-60000)})],'owner');
 for (const collection of [applications,representatives]) {
  await commit([write(collection+'/expired',{applicantUid:actors.member.uid,applicantEmail:actors.member.email,status:'pending',academicYear:'2569'})],'member',403);
 }
}
console.log('Application rules: authorized member submits; forged identity, approval, and invalid year rejected.');
