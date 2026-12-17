import http from 'node:http';
import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
import {assertEnvironment} from './engine.mjs';
const base='http://127.0.0.1:4198';
assert.throws(()=>assertEnvironment({FIRESTORE_EMULATOR_HOST:'firestore.googleapis.com',GCLOUD_PROJECT:'departmentwebsite-5aec1'}));
const catalog=await fetch(base+'/api/catalog').then(r=>r.json());assert.equal(catalog.project,'demo-permission-lab');assert.equal(catalog.connected,true);
const post=async(path,body,headers={})=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json','X-Permission-Lab':catalog.csrf,...headers},body:JSON.stringify(body)});return {status:r.status,data:await r.json()};};
const selection={operationIds:['booking-approve'],actorIds:['staff-external'],scenarioId:'normal',layout:'grouped-v1'};
assert.equal((await post('/api/jobs',selection,{'X-Permission-Lab':'wrong'})).status,403);
assert.equal((await post('/api/jobs',selection,{Origin:'https://untrusted.example'})).status,403);
assert.equal((await post('/api/jobs',{...selection,project:'production'})).status,400);
assert.equal((await post('/api/jobs',{...selection,operationIds:['unknown']})).status,400);
assert.equal((await post('/api/jobs',{...selection,operationIds:['settings'],scenarioId:'missing-audit'})).status,400);
assert.equal((await fetch(base+'/.firebaserc')).status,404);
const badHostStatus=await new Promise((resolve,reject)=>{const req=http.request(base+'/api/catalog',{headers:{Host:'untrusted.example'}},res=>{res.resume();resolve(res.statusCode);});req.on('error',reject);req.end();});
assert.equal(badHostStatus,403);
async function run(body){
 const start=await post('/api/jobs',body);assert.equal(start.status,202,JSON.stringify(start.data));
 const deadline=Date.now()+240000;let job;
 do{await new Promise(r=>setTimeout(r,250));job=await fetch(base+'/api/jobs/'+start.data.id).then(r=>r.json());if(Date.now()>deadline)throw Error('Test job timed out');}while(job.state==='running');
 assert.equal(job.state,'completed',JSON.stringify(job.results.filter(r=>r.status!=='pass')));
 return job;
}
const normal=await run({...selection,operationIds:catalog.operations.map(o=>o.id),actorIds:catalog.actors.map(a=>a.id)});
await mkdir('.local/permission-lab',{recursive:true});await writeFile('.local/permission-lab/test-normal.json',JSON.stringify(normal,null,2));
const failures=normal.results.filter(r=>r.status!=='pass');console.log(JSON.stringify({cases:normal.total,failures:failures.map(r=>({operation:r.operationId,actor:r.actorId,expected:r.expected,actual:r.actual,error:r.details.error,verification:r.verification}))},null,2));
assert.equal(failures.length,0);
for(const scenario of catalog.scenarios.filter(s=>s.id!=='normal')){
 const {supports}=await import('./catalog.mjs');
 const job=await run({...selection,operationIds:catalog.operations.filter(o=>supports(o,scenario.id)).map(o=>o.id),actorIds:['member-university','staff-external','admin-external'],scenarioId:scenario.id});
 assert.equal(job.failed+job.errors,0,JSON.stringify(job.results.filter(r=>r.status!=='pass')));console.log(scenario.id+': '+job.total+' passed');
}
const legacy=await run({...selection,operationIds:catalog.operations.map(o=>o.id),actorIds:['member-university','staff-external','admin-external'],layout:'legacy'});
assert.equal(legacy.failed+legacy.errors,0,JSON.stringify(legacy.results.filter(r=>r.status!=='pass')));
console.log('Legacy: '+legacy.total+' passed');
const longJob=await post('/api/jobs',{...selection,operationIds:catalog.operations.map(o=>o.id),actorIds:catalog.actors.map(a=>a.id)});assert.equal(longJob.status,202);
assert.equal((await post('/api/jobs',selection)).status,409);
assert.equal((await post('/api/jobs/'+longJob.data.id+'/cancel',{})).status,200);
let cancelled;do{await new Promise(r=>setTimeout(r,200));cancelled=await fetch(base+'/api/jobs/'+longJob.data.id).then(r=>r.json());}while(cancelled.state==='running');
assert.equal(cancelled.state,'cancelled');assert.ok(cancelled.done<cancelled.total);
console.log('Host isolation, CSRF, input validation, serialization, and cancellation passed.');
