import assert from 'node:assert/strict';
const project=process.env.GCLOUD_PROJECT;
if(!project?.startsWith('demo-')||!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Dedicated demo emulator required');
const base=`http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${project}/databases/(default)/documents`;
const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,v instanceof Date?{timestampValue:v.toISOString()}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:typeof v==='object'?{mapValue:{fields:fields(v)}}:{stringValue:v}]));
const token=(uid,email)=>{const now=Math.floor(Date.now()/1000);return [{alg:'none',typ:'JWT'},{sub:uid,user_id:uid,email,email_verified:true,aud:project,iss:'https://securetoken.google.com/'+project,iat:now,exp:now+3600}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.';};
async function put(path,data,who='owner'){const r=await fetch(base+'/'+path,{method:'PATCH',headers:{Authorization:'Bearer '+who,'Content-Type':'application/json'},body:JSON.stringify({fields:fields(data)})});return {status:r.status,body:await r.text()};}
await put('system/migrations/control/runtime',{epoch:2,writesPaused:false,layouts:{identity:'grouped-v1',personnel:'grouped-v1'}});
for(const cohort of ['identity','personnel'])await put('system/migrations/layout/'+cohort,{activeLayout:'grouped-v1',writesPaused:false});
const email='renewal@example.test',uid='renewal',who=token(uid,email),path='identity/main/emailAccess/'+email;
const old={email,uid,status:'approved',active:true,requestedAt:new Date(Date.now()-86400000),createdAt:new Date(Date.now()-86400000),startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()-1000),reviewReason:'Old approval'};
await put(path,old);
const r=await fetch(base+':commit',{method:'POST',headers:{Authorization:'Bearer '+who,'Content-Type':'application/json'},body:JSON.stringify({writes:[{update:{name:`projects/${project}/databases/(default)/documents/`+path,fields:fields({email,uid,status:'pending',active:false,name:'Renewal test',organization:'Org',requestReason:'New work'})},updateMask:{fieldPaths:['email','uid','status','active','name','organization','requestReason']},updateTransforms:[{fieldPath:'requestedAt',setToServerValue:'REQUEST_TIME'},{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}]}]})});
assert.equal(r.status,200,await r.text());

const staffEmail='staff@example.test',staff=token('staff',staffEmail);
await put('identity/main/administrators/staff',{uid:'staff',email:staffEmail,active:true});
await put('identity/main/accessConfiguration/status',{initialized:true});
const queue=await fetch(base+'/identity/main:runQuery',{method:'POST',headers:{Authorization:'Bearer '+staff,'Content-Type':'application/json'},body:JSON.stringify({structuredQuery:{from:[{collectionId:'emailAccess'}],where:{fieldFilter:{field:{fieldPath:'status'},op:'EQUAL',value:{stringValue:'pending'}}}}})});
assert.equal(queue.status,200,await queue.clone().text());
assert((await queue.json()).some(item=>item.document?.name.endsWith('/'+email)),'staff queue sees the submitted renewal');
const latest=await fetch(base+'/'+path,{headers:{Authorization:'Bearer '+who}});
assert.equal(latest.status,200);
const pending=(await latest.json()).fields;
assert.equal(pending.status.stringValue,'pending');
assert.equal(pending.active.booleanValue,false);
// A second pending application and a forged approval remain denied.
const duplicate=await put(path,{...old,status:'pending',active:false,name:'Renewal test',organization:'Org',requestReason:'Duplicate'},who);
assert.equal(duplicate.status,403);
assert.equal((await put(path,{...old,status:'approved',active:true,endsAt:new Date(Date.now()+3600000)},who)).status,403);
const decision=await fetch(base+':commit',{method:'POST',headers:{Authorization:'Bearer '+staff,'Content-Type':'application/json'},body:JSON.stringify({writes:[{update:{name:`projects/${project}/databases/(default)/documents/`+path,fields:fields({status:'approved',active:true,startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+3600000),reviewReason:'New approval'})},updateMask:{fieldPaths:['status','active','startsAt','endsAt','reviewReason']},updateTransforms:[{fieldPath:'reviewedAt',setToServerValue:'REQUEST_TIME'},{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}]}]})});
assert.equal(decision.status,200,await decision.text());
const approved=await fetch(base+'/'+path,{headers:{Authorization:'Bearer '+who}});
assert.equal(approved.status,200);
const grant=(await approved.json()).fields;
assert.equal(grant.status.stringValue,'approved');assert.equal(grant.active.booleanValue,true);
assert(new Date(grant.startsAt.timestampValue)<=new Date()&&new Date(grant.endsAt.timestampValue)>new Date());
assert.equal(grant.requestReason.stringValue,'New work');
// A first application must also avoid evaluating the staff hierarchy first.
const freshEmail='fresh@example.test',fresh=token('fresh',freshEmail);
const create=await fetch(base+':commit',{method:'POST',headers:{Authorization:'Bearer '+fresh,'Content-Type':'application/json'},body:JSON.stringify({writes:[{update:{name:`projects/${project}/databases/(default)/documents/identity/main/emailAccess/`+freshEmail,fields:fields({email:freshEmail,uid:'fresh',name:'Fresh',organization:'Org',requestReason:'New',status:'pending',active:false})},updateTransforms:['requestedAt','updatedAt','createdAt'].map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))}]} )});
assert.equal(create.status,200,await create.text());
console.log('Production runtime access flow: expired applicant submits, staff queue reads and approves, applicant reads new grant, duplicate and self-approval denied, first application accepted.');
