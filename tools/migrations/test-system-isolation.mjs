import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {SYSTEM_PATHS,systemCohort} from '../../functions/system-layout.js';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8305')throw Error('Dedicated demo emulator required');
const project='demo-system-isolation',base=`http://127.0.0.1:8305/v1/projects/${project}/databases/(default)/documents`;
const email='tuwanon.kimchiang@gmail.com',token=[{alg:'none',typ:'JWT'},{aud:project,iss:'https://securetoken.google.com/'+project,sub:'admin',user_id:'admin',email,email_verified:true,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600}].map(o=>Buffer.from(JSON.stringify(o)).toString('base64url')).join('.')+'.';
let checks=0;
async function request(path,{method='GET',who='',fields}={},expected){const r=await fetch(base+'/'+path,{method,headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who}:{})},...(fields?{body:JSON.stringify({fields})}:{})});const body=await r.text();assert.equal(r.status,expected,method+' '+path+': '+body);checks++;}
const marker=(c,activeLayout,writesPaused=false)=>request('system/migrations/layout/'+c,{method:'PATCH',who:'owner',fields:{activeLayout:{stringValue:activeLayout},writesPaused:{booleanValue:writesPaused}}},200);
for(const [key,path]of Object.entries(SYSTEM_PATHS)){
 for(const p of [key,path])await request(p+'/fixture',{method:'PATCH',who:'owner',fields:{fixture:{booleanValue:true}}},200);
 await marker(systemCohort(key),'grouped-v1');await request(key+'/fixture',{},403);
}
for(const key of ['publicCache','appSettings','site_daily_visitors','site_daily_unique_visitors','site_stats']){
 const path=SYSTEM_PATHS[key];await request(path+'/fixture',{},200);await marker(systemCohort(key),'broken');await request(path+'/fixture',{},403);await request(key+'/fixture',{},403);await marker(systemCohort(key),'grouped-v1');
}
const cacheWrite=path=>request(path+'/news',{method:'PATCH',who:token,fields:{fixture:{booleanValue:true}}},200);
await cacheWrite(SYSTEM_PATHS.publicCache);
await marker('cache','grouped-v1',true);await request(SYSTEM_PATHS.publicCache+'/news',{method:'PATCH',who:token,fields:{fixture:{booleanValue:false}}},403);await marker('cache','grouped-v1');
await marker('content','grouped-v1',true);await request(SYSTEM_PATHS.publicCache+'/news',{method:'PATCH',who:token,fields:{fixture:{booleanValue:false}}},403);await marker('content','grouped-v1');
// Explicit cache selection overrides the older content pilot; no overlapping allow reopens inactive data.
await marker('cache','legacy');await request(SYSTEM_PATHS.publicCache+'/news',{},403);await cacheWrite('publicCache');
await request('system/migrations/layout/cache',{method:'DELETE',who:'owner'},200);await request(SYSTEM_PATHS.publicCache+'/news',{},200);await request('publicCache/news',{},403);
await marker('configuration','grouped-v1',true);await request(SYSTEM_PATHS.appSettings+'/global',{method:'PATCH',who:token,fields:{enabled:{booleanValue:true}}},403);
await marker('configuration','grouped-v1');await request(SYSTEM_PATHS.appSettings+'/global',{method:'PATCH',who:token,fields:{enabled:{booleanValue:true}}},200);
const result={checks,inactiveRootsDenied:true,invalidMarkersDenied:true,cachePilotCompatibility:true,cacheAndContentFreeze:true,configurationFreeze:true};await writeFile('.local/system-rehearsal/isolation-result.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
