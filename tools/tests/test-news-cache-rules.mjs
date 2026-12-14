import assert from 'node:assert/strict';
import {createClient} from '../migrations/firestore-transfer-rest.mjs';
const project='demo-news-permission';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:18597')throw Error('Local emulator required');
const client=await createClient({project}),base='http://127.0.0.1:18597/v1/'+client.database+'/documents';
const encode=v=>typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:typeof v==='string'?{stringValue:v}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:{mapValue:{fields:fields(v)}};
const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,encode(v)]));
const set=async(p,o)=>client.commit([{update:{name:client.database+'/documents/'+p,fields:fields(o)}}]);
const cohorts=['identity','personnel','cache','content','organizations'];
await set('system/migrations/control/runtime',{epoch:2,writesPaused:false,layouts:Object.fromEntries(cohorts.map(k=>[k,'grouped-v1']))});
for(const c of cohorts)await set('system/migrations/layout/'+c,{activeLayout:'grouped-v1',writesPaused:false});
await set('identity/main/accessConfiguration/status',{initialized:true});
await set('identity/main/accessConfiguration/administrators',{initialized:true});
for(const [uid,email,admin] of [['staff','staff@chula.ac.th',false],['admin','admin@example.com',true],['owner','tuwanon.kimchiang@gmail.com',false]]) {
 await set('personnel/main/legacyProfiles/'+email,{email,role:'1',allowedPages:['content-news-staff']});
 if(admin)await set('identity/main/administrators/'+uid,{uid,email,active:true});
 const now=Math.floor(Date.now()/1000);const token=[{alg:'none',typ:'JWT'},{aud:project,iss:'https://securetoken.google.com/'+project,sub:uid,user_id:uid,email,email_verified:true,iat:now,exp:now+3600,firebase:{sign_in_provider:'google.com'}}].map(o=>Buffer.from(JSON.stringify(o)).toString('base64url')).join('.')+'.';
 for(const path of ['content/main/news/'+uid,'system/cache/entries/news']){
 const r=await fetch(base+'/'+path,{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({fields:fields({title:'Fixture',status:'published',pinned:true})})});
 assert.equal(r.status,200,uid+' '+path+': '+await r.text());
 }
}

const tokenFor = (email, uid = email) => {
 const now=Math.floor(Date.now()/1000);
 return [{alg:'none',typ:'JWT'},{aud:project,iss:'https://securetoken.google.com/'+project,sub:uid,user_id:uid,email,email_verified:true,iat:now,exp:now+3600,firebase:{sign_in_provider:'google.com'}}].map(o=>Buffer.from(JSON.stringify(o)).toString('base64url')).join('.')+'.';
};
const staffToken=tokenFor('staff@chula.ac.th','staff');
async function writeCache(token, expected) {
 const r=await fetch(base+'/system/cache/entries/news',{method:'PATCH',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({fields:fields({items:[]})})});
 assert.equal(r.status,expected,await r.text());
}
await writeCache('',403);
await writeCache(tokenFor('member@chula.ac.th'),403);
await set('personnel/main/legacyProfiles/suspended@chula.ac.th',{role:'1',retentionNoActivePositions:true});
await writeCache(tokenFor('suspended@chula.ac.th'),403);
for(const c of ['content','organizations','cache']) {
 await set('system/migrations/layout/'+c,{activeLayout:'grouped-v1',writesPaused:true});
 await writeCache(staffToken,403);
 await set('system/migrations/layout/'+c,{activeLayout:'grouped-v1',writesPaused:false});
}
await set('system/migrations/control/runtime',{epoch:2,writesPaused:true,layouts:Object.fromEntries(cohorts.map(k=>[k,'grouped-v1']))});
await writeCache(staffToken,403);
await set('system/migrations/control/runtime',{epoch:2,writesPaused:false,layouts:Object.fromEntries(cohorts.map(k=>[k,'grouped-v1']))});
for(const c of ['content','organizations'])await client.commit([{delete:client.database+'/documents/system/migrations/layout/'+c}]);
await writeCache(staffToken,200);
console.log('PASS: staff/admin cache writes, unauthorized/suspended denial, all pause guards, and missing optional markers');
