import assert from 'node:assert/strict';
const host=process.env.FIRESTORE_EMULATOR_HOST;
if(!host||!/^127\.0\.0\.1:\d+$/.test(host))throw Error('Local Firestore emulator required');
const project=process.env.GCLOUD_PROJECT;
if(!project?.startsWith('demo-'))throw Error('Demo project required');
const base=`http://${host}/v1/projects/${project}/databases/(default)/documents`;
const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,v instanceof Date?{timestampValue:v.toISOString()}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:typeof v==='object'?{mapValue:{fields:fields(v)}}:{stringValue:v}]));
const token=(uid,email)=>{
 const now=Math.floor(Date.now()/1000);
 return [{alg:'none',typ:'JWT'},{sub:uid,user_id:uid,email,email_verified:true,aud:project,iss:'https://securetoken.google.com/'+project,iat:now,exp:now+3600}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.';
};
async function put(path,data,who='owner',expected=200){
 const r=await fetch(base+'/'+path,{method:'PATCH',headers:{Authorization:'Bearer '+who,'Content-Type':'application/json'},body:JSON.stringify({fields:fields(data)})});
 assert.equal(r.status,expected,path+': '+await r.text());
}
for(const layout of ['legacy','grouped-v1']){
 const users=layout==='legacy'?'userProfiles':'identity/main/users';
 const access=layout==='legacy'?'authEmailAccess':'identity/main/emailAccess';
 const runtime={epoch:2,writesPaused:false,layouts:{identity:layout,personnel:layout}};
 await put('system/migrations/control/runtime',runtime);
 for(const cohort of ['identity','personnel'])await put('system/migrations/layout/'+cohort,{activeLayout:layout,writesPaused:false});
 const email='temporary@example.test',uid='consent-'+layout,who=token(uid,email);
 const grant={email,status:'approved',active:true,startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+3600000)};
 const consent={uid,email,globalServiceConsentAccepted:true,globalServiceConsentVersion:'v4',privacyNoticeAcknowledged:true,privacyNoticeVersion:'v4',globalServiceConsentAcceptedAt:new Date(),globalServiceConsentUpdatedAt:new Date(),privacyNoticeAcknowledgedAt:new Date()};
 await put(access+'/'+email,grant);
 // New and existing profiles both work with a valid temporary grant.
 await put(users+'/'+uid,consent,who);
 await put(users+'/'+uid,{...consent,firstName:'Existing'},who);
 const read=await fetch(base+'/'+users+'/'+uid,{headers:{Authorization:'Bearer '+who}});
 assert.equal(read.status,200,'owner can read accepted consent: '+await read.text());
 await put(users+'/another-user',{...consent,uid:'another-user'},who,403);
 await put(users+'/'+uid,{...consent,uid:'another-user'},who,403);
 await put(users+'/'+uid,{...consent,email:'another@example.test'},who,403);
 await put(users+'/'+uid,consent,token('outsider','outsider@example.test'),403);
 for(const change of [{endsAt:new Date(Date.now()-1000)},{startsAt:new Date(Date.now()+60000)},{active:false},{status:'rejected'}]){
  await put(access+'/'+email,{...grant,...change});
  await put(users+'/'+uid,consent,who,403);
 }
 await put(access+'/'+email,grant);
 await put('system/migrations/control/runtime',{...runtime,writesPaused:true});
 await put(users+'/'+uid,consent,who,403);
 await put('system/migrations/control/runtime',runtime);
 await put('system/migrations/layout/identity',{activeLayout:layout,writesPaused:true});
 await put(users+'/'+uid,consent,who,403);
 await put('system/migrations/layout/identity',{activeLayout:layout,writesPaused:false});
 for(const address of ['member@chula.ac.th','tuwanon.kimchiang@gmail.com']){
  const id=address.split('@')[0];
  await put(users+'/'+id,{...consent,uid:id,email:address},token(id,address));
 }
 console.log('Consent rules passed:',layout,'valid/expired/future/revoked grants, ownership, identity, and write freezes');
}
