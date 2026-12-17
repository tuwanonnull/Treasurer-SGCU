import assert from 'node:assert/strict';
import {MIGRATION_COHORTS} from '../../functions/migration-runtime.js';
const host=process.env.FIRESTORE_EMULATOR_HOST, project='demo-budget-meeting';
assert.match(host||'',/^127\.0\.0\.1:\d+$/);
const root=`projects/${project}/databases/(default)/documents`,base=`http://${host}/v1/${root}`;
const grouped=process.env.PERMISSION_LAYOUT!=='legacy';
const path=(legacy,modern)=>grouped?modern:legacy;
const val=v=>v instanceof Date?{timestampValue:v.toISOString()}:v===null?{nullValue:null}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:typeof v==='string'?{stringValue:v}:Array.isArray(v)?{arrayValue:{values:v.map(val)}}:{mapValue:{fields:fields(v)}};
const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,val(v)]));
const write=(p,data,transforms=[])=>({update:{name:root+'/'+p,fields:fields(data)},updateTransforms:transforms.map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))});
const token=a=>{const now=Math.floor(Date.now()/1000);return [{alg:'none',typ:'JWT'},{sub:a.id,user_id:a.id,email:a.email,email_verified:true,aud:project,iss:`https://securetoken.google.com/${project}`,iat:now,exp:now+3600}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.';};
async function commit(writes,actor){const r=await fetch(base+':commit',{method:'POST',headers:{Authorization:'Bearer '+(actor?token(actor):'owner'),'Content-Type':'application/json'},body:JSON.stringify({writes})});return {status:r.status,body:await r.text()};}
async function seed(writes){const r=await commit(writes);assert.equal(r.status,200,r.body);}
const layouts=Object.fromEntries(MIGRATION_COHORTS.map(c=>[c,grouped?'grouped-v1':'legacy']));
const runtime={epoch:2,writesPaused:false,layouts};
await seed([write('system/migrations/control/runtime',runtime),...MIGRATION_COHORTS.map(c=>write('system/migrations/layout/'+c,{activeLayout:layouts[c],writesPaused:false}))]);
const profilePath=path('staffProfiles','personnel/main/legacyProfiles'),accessPath=path('authEmailAccess','identity/main/emailAccess'),auditPath=path('auditLogs','system/audit/generalEvents');
const actors=[];
for(const kind of ['staff','head','admin','member','expired','revoked','inactive','wrongYear'])for(const external of [false,true]) {
 const id=`matrix-${kind}-${external?'external':'university'}`,email=id+(external?'@example.test':'@chula.ac.th');
 const actor={id,email,kind,external};actors.push(actor);
 if(!['member','admin'].includes(kind))await seed([write(profilePath+'/'+email,{role:kind==='head'?'0':'1',allowedPages:['borrow-assets-staff'],borrowAcademicYears:[kind==='wrongYear'?'2568':'2569'],budgetAcademicYears:[kind==='wrongYear'?'2568':'2569'],headAcademicYears:kind==='head'?['2569']:[],...(kind==='inactive'?{retentionNoActivePositions:true}:{})})]);
 if(external)await seed([write(accessPath+'/'+email,{email,status:'approved',active:kind!=='revoked',startsAt:new Date(Date.now()-3600000),endsAt:new Date(Date.now()+(kind==='expired'?-60000:3600000))})]);
 if(kind==='admin')await seed([write(path('systemAdminGrants','identity/main/administrators')+'/'+id,{uid:id,email,active:true})]);
}
const staff=a=>!['member','inactive'].includes(a.kind)&&(!a.external||!['expired','revoked'].includes(a.kind));
const head=a=>['head','admin'].includes(a.kind);
const annual=a=>staff(a)&&a.kind!=='wrongYear';
const cases=[
 ['news',path('newsItems','content/main/news'),{status:'draft',title:'Test'},'content.news.create','newsItem',staff],
 ['documents',path('downloadDocuments','content/main/documents'),{status:'draft',title:'Test'},'content.document.create','downloadDocument',staff],
 ['rooms',path('meetingRooms','services/rooms/catalog'),{name:'Test'},'meeting_room.created','meetingRoom',staff],
 ['holidays',path('meetingRoomHolidays','services/rooms/holidays'),{date:'2027-01-01',name:'Test'},'meeting_holiday.created','meetingRoomHoliday',staff],
 ['organizations',path('organizationCatalog','organizations/main/catalog'),{status:'active',name:'Test'},'staff.organization_catalog.upsert','organizationCatalogItem',staff],
 ['cache',path('publicCache','system/cache/entries'),{items:[]},'content.news.import','newsItem',staff],
 ['email-access',accessPath,{status:'approved',active:true,startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+3600000)},'staff.auth_access.upsert','authEmailAccess',head],
 ['positions',path('staffPositionCatalog','personnel/main/positionCatalog'),{name:'Test'},'staff.position.create','staffPosition',head],
 ['settings',path('appSettings','system/configuration/settings'),{config:{}},null,null,head],
 ['borrow-catalog',path('borrowAssetCatalog','services/borrowing/assets'),{name:'Test',approved:true},null,null,staff],
 ['borrow-stock',path('borrowAssetStockReservations','services/borrowing/stockReservations'),{reserved:1},null,null,staff],
 ['borrow-status',path('borrowAssetRequests','services/borrowing/requests'),{requesterEmail:'requester@chula.ac.th',pickupDate:'2026-12-17',returnDate:'2026-12-18',academicYear:'2569',status:'approved',borrowProjectId:''},'borrow.request.status_update','borrowAssetRequest',annual],
 ['budget-meeting',path('budgetMeetings','services/budget/meetings'),{academicYear:'2569',ownerUid:'',title:'Test',status:'active',currentPollId:''},null,null,annual],
 ['budget-poll',path('budgetMeetingPolls','services/budget/polls'),{academicYear:'2569',ownerUid:'',title:'Test',status:'draft',kind:'satisfaction',summary:'',options:['yes'],optionIds:['yes'],voterCount:1},null,null,annual],
 ['budget-settings',path('budgetApprovalSettings','services/budget/settings'),{academicYear:'2569'},'budget.settings.update','budgetApprovalSettings',annual],
 ['budget-request',path('budgetApprovalRequests','services/budget/requests'),{academicYear:'2569',budgetRoundYear:'2569',status:'approved'},'budget.request.update','budgetApprovalRequest',annual],
 ['representative-review',path('organizationRepresentativeApplications','organizations/main/representativeApplications'),{academicYear:'2569',status:'approved',applicantEmail:'requester@chula.ac.th',applicantUid:'requester'},'staff.org_representative.status_update','orgRepresentativeApplication',head]
];
let count=0;const failures=[];
for(const a of actors)for(const [label,collection,data,action,entityType,allowed] of cases) {
 const id=a.id+'-'+label+(label==='email-access'?'@example.test':''),p=collection+'/'+id;
 const payload=label==='email-access'?{...data,email:id}:['budget-meeting','budget-poll'].includes(label)?{...data,ownerUid:a.id}:data;
 const before=['borrow-status','representative-review','budget-settings'].includes(label)?{...data,status:'pending'}:null;
 if(before)await seed([write(p,before)]);
 const writes=[write(p,payload,['budget-meeting','budget-poll'].includes(label)?['createdAt']:['updatedAt'])];
 if(action)writes.push(write(auditPath+'/'+id,{action,entityType,entityId:id,before,after:payload,actorUid:a.id,actorEmail:a.email,actorRole:'staff',source:'web_app_staff',metadata:{schemaVersion:2}},['timestamp']));
 const expected=allowed(a)?200:403,result=await commit(writes,a);count++;
 if(result.status!==expected)failures.push({actor:a.id,case:label,expected,...result});
}
console.log(JSON.stringify({layout:grouped?'grouped-v1':'legacy',cases:count,failures},null,2));
assert.equal(failures.length,0,'Permission matrix failed');
// Runtime and cohort guards must survive the optimization, including fallback
// behavior before a global runtime document exists.
const actor=actors.find(a=>a.kind==='staff'&&a.external),news=path('newsItems','content/main/news');
let guardSequence=0;
async function guard(expected){
 const id='guard-'+(++guardSequence),r=await commit([write(news+'/'+id,{status:'draft'})],actor);
 assert.equal(r.status,expected,r.body);
}
await seed([write('system/migrations/control/runtime',{...runtime,writesPaused:true})]);await guard(403);
await seed([write('system/migrations/control/runtime',{...runtime,epoch:0})]);await guard(403);
for(const key of ['identity','personnel','content']) {
 await seed([write('system/migrations/control/runtime',{...runtime,layouts:{...layouts,[key]:'invalid'}})]);await guard(403);
}
await seed([write('system/migrations/control/runtime',runtime),write('system/migrations/layout/content',{activeLayout:layouts.content,writesPaused:true})]);await guard(403);
await seed([write('system/migrations/layout/content',{activeLayout:layouts.content,writesPaused:false}),{delete:root+'/system/migrations/control/runtime'}]);await guard(200);
await seed([write('system/migrations/control/runtime',{epoch:2,writesPaused:false})]);await guard(200);
await seed([write('system/migrations/control/runtime',runtime)]);
// Import-sized batches share the same authorization helpers and audit checks.
const batch=[];
for(let i=0;i<100;i++) {
 const id='bulk-'+i;
 batch.push(write(news+'/'+id,{status:'draft'}),write(auditPath+'/'+id,{action:'content.news.import',entityType:'newsItem',entityId:id,before:null,after:{status:'draft'},actorUid:actor.id,actorEmail:actor.email,actorRole:'staff',source:'web_app_staff',metadata:{}},['timestamp']));
}
const imported=await commit(batch,actor);assert.equal(imported.status,200,imported.body);
console.log('Global/cohort freeze, invalid layouts, legacy marker fallback, and 100-record audited import passed.');
// Changing an annual resource must authorize both years, not only the new one.
for(const label of ['budget-settings','budget-request','representative-review']) {
 const entry=cases.find(c=>c[0]===label);
 for(const [from,to] of [['2569','2568'],['2568','2569']])for(const kind of ['head','admin']) {
  const a=actors.find(a=>a.kind===kind&&a.external),id=`year-${label}-${kind}-${from}`,p=entry[1]+'/'+id;
  const data={...entry[2],academicYear:from,...(label==='budget-request'?{budgetRoundYear:from}:{})};
  await seed([write(p,data)]);
  const result=await commit([write(p,{...data,academicYear:to,...(label==='budget-request'?{budgetRoundYear:to}:{})})],a);
  assert.equal(result.status,kind==='admin'?200:403,result.body);
 }
}
const polls=path('budgetMeetingPolls','services/budget/polls'),pollId='permission-vote',org='SGCU-01.00';
await seed([write(polls+'/'+pollId,{academicYear:'2569',ownerUid:'chair',status:'open',kind:'satisfaction',optionIds:['yes'],options:['yes'],progressVersion:1}),write(polls+'/'+pollId+'/voters/'+org,{email:actor.email,name:'Voter'})]);
const vote=await commit([write(polls+'/'+pollId+'/participation/'+org,{},['createdAt']),write(polls+'/'+pollId+'/ballots/'+org,{uid:actor.id,choices:['yes']},['createdAt'])],actor);
assert.equal(vote.status,200,vote.body);
const outsider=actors.find(a=>a.kind==='member'&&a.external);
const forgedVote=await commit([write(polls+'/'+pollId+'/ballots/'+org,{uid:outsider.id,choices:['yes']},['createdAt'])],outsider);
assert.equal(forgedVote.status,403,forgedVote.body);
console.log('Annual changes require both years; external voter ballot/receipt commit passes and impersonation is denied.');
