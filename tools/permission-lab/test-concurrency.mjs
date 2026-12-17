import http from 'node:http';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:4198';
let c;
for(let attempt=0;attempt<30;attempt++){
 try{c=await fetch(base+'/api/catalog').then(r=>r.json());if(c.connected)break;}catch{}
 await new Promise(r=>setTimeout(r,500));
}
assert.ok(c?.connected);
const body={operationIds:c.operations.map(o=>o.id),actorIds:c.actors.map(a=>a.id),scenarioId:'normal',layout:'grouped-v1'};
const headers={'Content-Type':'application/json','X-Permission-Lab':c.csrf};
const badHostStatus=await new Promise((resolve,reject)=>{const req=http.request(base+'/api/catalog',{headers:{Host:'untrusted.example'}},res=>{res.resume();resolve(res.statusCode);});req.on('error',reject);req.end();});
assert.equal(badHostStatus,403);
const starts=await Promise.all(Array.from({length:12},async()=>{const r=await fetch(base+'/api/jobs',{method:'POST',headers,body:JSON.stringify(body)});return {status:r.status,data:await r.json()};}));
assert.equal(starts.filter(r=>r.status===202).length,1);
assert.equal(starts.filter(r=>r.status===409).length,11);
const id=starts.find(r=>r.status===202).data.id;
await fetch(base+'/api/jobs/'+id+'/cancel',{method:'POST',headers,body:'{}'});
let state;do{await new Promise(r=>setTimeout(r,100));state=await fetch(base+'/api/jobs/'+id).then(r=>r.json());}while(state.state==='running');
assert.equal(state.state,'cancelled');console.log('Concurrent start: exactly one job accepted out of 12; Host check and cancellation passed.');
