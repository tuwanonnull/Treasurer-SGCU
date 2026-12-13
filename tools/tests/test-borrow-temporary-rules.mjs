import assert from 'node:assert/strict';
const host=process.env.FIRESTORE_EMULATOR_HOST,project=process.env.GCLOUD_PROJECT;
if(!/^127\.0\.0\.1:\d+$/.test(host||'')||!project?.startsWith('demo-'))throw Error('Local demo emulator required');
const root=`projects/${project}/databases/(default)/documents`,base=`http://${host}/v1/${root}`;
const value=v=>v instanceof Date?{timestampValue:v.toISOString()}:v===null?{nullValue:null}:Array.isArray(v)?{arrayValue:{values:v.map(value)}}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:typeof v==='object'?{mapValue:{fields:fields(v)}}:{stringValue:v};
const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,value(v)]));
const token=(uid,email)=>{const now=Math.floor(Date.now()/1000);return [{alg:'none',typ:'JWT'},{sub:uid,user_id:uid,email,email_verified:true,aud:project,iss:'https://securetoken.google.com/'+project,iat:now,exp:now+3600}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.';};
const write=(path,data,mask)=>({update:{name:root+'/'+path,fields:fields(data)},...(mask?{updateMask:{fieldPaths:mask}}:{})});
async function commit(writes,who='owner',expected=200){
 const r=await fetch(base+':commit',{method:'POST',headers:{Authorization:'Bearer '+who,'Content-Type':'application/json'},body:JSON.stringify({writes})});
 assert.equal(r.status,expected,await r.text());
}
async function get(path,who,expected=200){const r=await fetch(base+'/'+path,{headers:{Authorization:'Bearer '+who}});const body=await r.json();assert.equal(r.status,expected,JSON.stringify(body));return body;}
for(const layout of ['legacy','grouped-v1']){
 const users=layout==='legacy'?'userProfiles':'identity/main/users',access=layout==='legacy'?'authEmailAccess':'identity/main/emailAccess';
 const requests=layout==='legacy'?'borrowAssetRequests':'services/borrowing/requests',counters=layout==='legacy'?'borrowAssetRequestCounters':'services/borrowing/counters',projects=layout==='legacy'?'borrowProjects':'services/borrowing/projects';
 const runtime={epoch:2,writesPaused:false,layouts:{identity:layout,personnel:layout,borrowing:layout}};
 await commit([write('system/migrations/control/runtime',runtime),...['identity','personnel','borrowing'].map(cohort=>write('system/migrations/layout/'+cohort,{activeLayout:layout,writesPaused:false}))]);
 const email='borrow-temporary@example.test',uid='borrow-'+layout,who=token(uid,email),other=token('other','other@example.test');
 const grant={email,status:'approved',active:true,startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+3600000)};
 const projectData={name:'Open project',active:true,academicYear:'2569',opensAt:new Date(Date.now()-60000),closesAt:new Date(Date.now()+3600000),customWeekdays:true,pickupDays:[4]};
 await commit([write(access+'/'+email,grant),write(access+'/other@example.test',{...grant,email:'other@example.test'}),write(projects+'/open',projectData)]);
 const counter=counters+'/2569-TEST',counterData=lastRunning=>({prefix:'2569-TEST',termYY:'69',orgCode:'TEST',lastRunning,updatedAt:new Date()});
 const request=(linked=false)=>({requesterEmail:email,status:'pending',borrowProjectId:linked?'open':'',borrowProjectName:linked?'Open project':'',projectName:'องค์การบริหารสโมสรนิสิต',academicYear:'2569',pickupDate:'2026-12-17',returnDate:'2026-12-18',requestNo:'2569-TEST.001'});
 await get(counter,who,404);
 await commit([write(counter,counterData(1)),write(requests+'/direct',request())],who);
 await get(counter,who);
 await commit([write(counter,counterData(2)),write(requests+'/linked',request(true))],who);
 await get(requests+'/linked',who);
 // Query the correct parent for each layout, as the requester history does.
 const query=await fetch((layout==='legacy'?base:base+'/services/borrowing')+':runQuery',{method:'POST',headers:{Authorization:'Bearer '+who,'Content-Type':'application/json'},body:JSON.stringify({structuredQuery:{from:[{collectionId:requests.split('/').at(-1)}],where:{fieldFilter:{field:{fieldPath:'requesterEmail'},op:'EQUAL',value:{stringValue:email}}}}})});
 assert.equal(query.status,200,await query.text());
 await get(requests+'/linked',other,403);
 await commit([write(requests+'/linked',{status:'cancelled',updatedAt:new Date()},['status','updatedAt'])],who);
 await commit([write(requests+'/direct',{status:'cancelled',updatedAt:new Date()},['status','updatedAt'])],other,403);
 await commit([write(requests+'/direct',{status:'approved'},['status'])],who,403);
 await commit([write(requests+'/forged',{...request(),requesterEmail:'other@example.test'})],who,403);
 // A rejected request must not consume a request number.
 for(const patch of [{active:false},{closesAt:new Date(Date.now()-1000)},{opensAt:new Date(Date.now()+60000)},{pickupDays:[1]}]){
  await commit([write(projects+'/open',{...projectData,...patch})]);
  await commit([write(counter,counterData(3)),write(requests+'/denied',request(true))],who,403);
  assert.equal((await get(counter,'owner')).fields.lastRunning.integerValue,'2');
 }
 await commit([write(projects+'/open',projectData)]);
 for(const patch of [{endsAt:new Date(Date.now()-1000)},{startsAt:new Date(Date.now()+60000)},{active:false},{status:'rejected'}]){
  await commit([write(access+'/'+email,{...grant,...patch})]);
  await commit([write(counter,counterData(3)),write(requests+'/denied',request(true))],who,403);
 }
 await commit([write(access+'/'+email,grant)]);
 await commit([write(requests+'/year-forged',{...request(true),academicYear:'2568'})],who,403);
 await commit([write('system/migrations/control/runtime',{...runtime,writesPaused:true})]);
 await commit([write(requests+'/paused',request())],who,403);
 await commit([write('system/migrations/control/runtime',runtime)]);
 await commit([write('system/migrations/layout/borrowing',{activeLayout:layout,writesPaused:true})]);
 await commit([write(requests+'/paused',request())],who,403);
 await commit([write('system/migrations/layout/borrowing',{activeLayout:layout,writesPaused:false})]);
 await commit([write(users+'/'+uid,{uid,email})],who);
 for(const address of ['member@chula.ac.th','tuwanon.kimchiang@gmail.com'])await commit([write(requests+'/'+address.split('@')[0],{...request(true),requesterEmail:address})],token(address.split('@')[0],address));
 console.log('Borrow temporary rules passed:',layout,'counter+request atomic writes, direct/project requests, history, owner cancel, expired/revoked grants, project window/weekdays, forged ownership/year, freezes');
}
