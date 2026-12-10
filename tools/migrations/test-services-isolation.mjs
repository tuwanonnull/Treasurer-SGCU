import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {SERVICE_PATHS,serviceCohort,serviceCollections} from '../../functions/service-layout.js';
import {processRecord,manageRetention,sweepRetention} from '../../functions/retention-service.js';
const host=process.env.FIRESTORE_EMULATOR_HOST;
if(host!=='127.0.0.1:8302')throw Error('Dedicated emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
const app=initializeApp({projectId:'demo-budget-meeting'}),db=getFirestore(app);
const root='projects/demo-budget-meeting/databases/(default)/documents',base=`http://${host}/v1/${root}`;
const token=uid=>[{alg:'none',typ:'JWT'},{sub:uid,user_id:uid,email:uid+'@chula.ac.th',email_verified:true,aud:'demo-budget-meeting',iss:'https://securetoken.google.com/demo-budget-meeting',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.';
const encode=v=>typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:{stringValue:v};
let checks=0;
async function write(uid,path,data,status=200){const r=await fetch(base+':commit',{method:'POST',headers:{Authorization:'Bearer '+token(uid),'Content-Type':'application/json'},body:JSON.stringify({writes:[{update:{name:root+'/'+path,fields:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,encode(v)]))},updateMask:{fieldPaths:Object.keys(data)}}]})});assert.equal(r.status,status,await r.text());checks++;}
async function read(path,status){const r=await fetch(base+'/'+path,{headers:{Authorization:'Bearer '+token('head')}});assert.equal(r.status,status,path);await r.text();checks++;}
const marker=(cohort,layout,paused=false)=>db.doc('system/migrations/layout/'+cohort).set({activeLayout:layout,writesPaused:paused});
try{
 await db.doc('staffProfiles/head@chula.ac.th').set({role:'0',headAcademicYears:['2569'],budgetAcademicYears:['2569'],borrowAcademicYears:['2569']});
 // Every physical root has exactly one active read location and rejects writes while frozen.
 for(const [key,path] of Object.entries(SERVICE_PATHS)){
  const cohort=serviceCohort(key),data={status:'active',approved:true,academicYear:'2569',budgetRoundYear:'2569',requesterEmail:'head@chula.ac.th',ownerUid:'head'};
  await db.doc(key+'/isolation').set(data);await db.doc(path+'/isolation').set(data);
  for(const layout of ['legacy','grouped-v1']){
   await marker(cohort,layout);
   const active=layout==='legacy'?key:path,inactive=layout==='legacy'?path:key;
   // Some roots intentionally deny all client reads; inactive is always denied.
   await read(inactive+'/isolation',403);
   await marker(cohort,layout,true);await write('head',active+'/isolation',{status:'pending'},403);
   await assert.rejects(db.runTransaction(tx=>serviceCollections(db,tx,cohort)),{status:503});checks++;
  }
  await marker(cohort,'grouped-v1');
 }
 for(const layout of ['legacy','grouped-v1']){
  await marker('rooms',layout);const p=layout==='legacy'?'meetingRoomBookings':SERVICE_PATHS.meetingRoomBookings;
  await write('member',p+'/workflow',{requesterEmail:'member@chula.ac.th',status:'pending',date:'2099-12-01',startTime:'10:00',endTime:'11:00'});
  await write('outsider',p+'/workflow',{status:'cancel_requested'},403);
  await write('member',p+'/workflow',{status:'approved'},403);
  await write('head',p+'/workflow',{status:'approved'});
  await write('member',p+'/workflow',{status:'reschedule_requested'});
  await write('head',p+'/workflow',{status:'approved',startTime:'11:00',endTime:'12:00'});
  await write('member',p+'/workflow',{status:'cancel_requested'});
  await write('head',p+'/workflow',{status:'rejected'});
 }
 await db.doc('retentionSettings/policy').set({mode:'enabled',legacyStartedAt:new Date('2020-01-01')});
 const now=Date.parse('2035-01-01'),old=new Date('2020-01-01');
 const fixtures={borrowAssetRequests:{status:'returned',returnedAt:old},meetingRoomBookings:{status:'completed',endAt:old},borrowProjects:{active:false,closedAt:old},budgetApprovalRequests:{status:'approved',closedAt:old},budgetMeetings:{status:'closed',closedAt:old},budgetMeetingPolls:{status:'closed',closedAt:old}};
 for(const [key,data] of Object.entries(fixtures)){
  const cohort=serviceCohort(key),path=SERVICE_PATHS[key];await marker(cohort,'grouped-v1');
  const legacy=db.doc(key+'/expired'),active=db.doc(path+'/expired');await legacy.set(data);await active.set(data);
  assert.equal((await processRecord(db,legacy,{now})).reason,'inactive-layout');
  await marker(cohort,'grouped-v1',true);assert.equal((await processRecord(db,active,{now})).state,'hold');assert((await active.get()).exists);
  await marker(cohort,'grouped-v1');assert.equal((await processRecord(db,active,{now})).result,'deleted');assert((await legacy.get()).exists);checks+=4;
 }
 // Related records and child review holds are resolved in the same active service.
 await marker('budget','grouped-v1');const meetings=SERVICE_PATHS.budgetMeetings,polls=SERVICE_PATHS.budgetMeetingPolls;
 await db.doc(meetings+'/related').set({status:'closed',closedAt:old});
 await db.doc(polls+'/related').set({meetingId:'related',status:'closed',closedAt:old});
 assert.equal((await processRecord(db,db.doc(meetings+'/related'),{now})).reason,'dependent-history');
 await db.doc(polls+'/related/ballots/one').set({retentionHold:true});
 assert.equal((await processRecord(db,db.doc(polls+'/related'),{now})).reason,'child-review-hold');
 await db.doc(polls+'/related/ballots/one').set({choice:'a'});
 assert.equal((await processRecord(db,db.doc(polls+'/related'),{now})).result,'deleted');assert(!(await db.doc(polls+'/related/ballots/one').get()).exists);
 assert.equal((await processRecord(db,db.doc(meetings+'/related'),{now})).result,'deleted');checks+=5;
 // Administrative hold and preview APIs must follow the selected physical path.
 const user={uid:'retention-admin',email:'retention@example.invalid',emailVerified:true};
 const auth={verifyIdToken:async()=>({...user,email_verified:true}),getUser:async()=>user};
 await db.doc('systemAccess/administrators').set({members:[{uid:user.uid,email:user.email}]});
 const call=input=>manageRetention('Bearer synthetic',input,{db,auth,now:()=>now});
 for(const [key,data] of Object.entries(fixtures)){
  const path=SERVICE_PATHS[key],cohort=serviceCohort(key);await marker(cohort,'grouped-v1');
  await db.doc(path+'/held').set(data);await db.doc(key+'/held').set(data);
  await call({action:'hold',path:key+'/held',hold:true});
  assert.equal((await db.doc(path+'/held').get()).data().retentionHold,true);
  assert.equal((await db.doc(key+'/held').get()).data().retentionHold,undefined);
  await marker(cohort,'grouped-v1',true);await assert.rejects(call({action:'preview',collection:key}),{status:503});
  await marker(cohort,'legacy');await assert.rejects(call({action:'hold',path:path+'/held',hold:false}),{status:409});
  await marker(cohort,'grouped-v1');checks+=4;
 }
 const key='meetingRoomBookings',path=SERVICE_PATHS[key];
 const batch=db.batch();for(let i=0;i<51;i++)batch.set(db.doc(path+'/page-'+String(i).padStart(2,'0')),{status:'pending'});await batch.commit();
 const preview=await call({action:'preview',collection:key});assert(preview.cursor);assert.equal(preview.items.length,50);
 await marker('rooms','legacy');await assert.rejects(call({action:'preview',collection:key,cursor:preview.cursor}),{status:400});
 await marker('rooms','grouped-v1');
 await db.doc(path+'/expired-sweep').set(fixtures[key]);await db.doc('retentionCursors/'+key).set({lastId:'zzzz'});
 await sweepRetention({db,now,limit:25});assert(!(await db.doc(path+'/expired-sweep').get()).exists);
 assert.equal((await db.doc('retentionCursors/'+key).get()).data().lastId,'zzzz');
 const cursors=async()=>(await db.collection('retentionCursors').get()).docs.filter(d=>d.id.startsWith(key+'--')).map(d=>({id:d.id,data:d.data()}));
 const before=await cursors();assert(before.length);
 await db.doc(path+'/expired-race').set(fixtures[key]);let injected=false;
 const raced=new Proxy(db,{get(target,prop){if(prop==='runTransaction')return async callback=>{const value=await target.runTransaction(callback);if(value===path&&!injected){injected=true;await marker('rooms','grouped-v1',true);}return value;};const value=Reflect.get(target,prop);return typeof value==='function'?value.bind(target):value;}});
 assert.equal((await sweepRetention({db:raced,now,limit:25})).incomplete,true);assert(injected);
 assert((await db.doc(path+'/expired-race').get()).exists);assert.deepEqual(await cursors(),before);checks+=9;
 await marker('rooms','grouped-v1');
 console.log(JSON.stringify({serviceIsolationChecks:checks,roomsLifecycle:'passed',retention:'passed'}));
}finally{await deleteApp(app);}
