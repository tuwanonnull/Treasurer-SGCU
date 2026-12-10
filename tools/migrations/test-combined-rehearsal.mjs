import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {createClient} from './firestore-transfer-rest.mjs';
const project='demo-combined-rehearsal',host=process.env.FIRESTORE_EMULATOR_HOST;
if(!/^127\.0\.0\.1:\d+$/.test(host||''))throw Error('Loopback emulator required');
const admin=await createClient({project}),database=admin.database+'/documents';
const encode=v=>v===null?{nullValue:null}:v instanceof Date?{timestampValue:v.toISOString()}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:typeof v==='object'?{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:{stringValue:v};
const fields=v=>Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]));
const set=(p,data)=>admin.commit([{update:{name:database+'/'+p,fields:fields(data)}}]);
const token=role=>{const now=Math.floor(Date.now()/1000);return [{alg:'none',typ:'JWT'},{aud:project,iss:`https://securetoken.google.com/${project}`,sub:role,user_id:role,email:role+'@chula.ac.th',email_verified:true,iat:now,exp:now+3600,firebase:{sign_in_provider:'google.com'}}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.';};
async function request(suffix,role,body,expected=200) {
  const response=await fetch(`http://${host}/v1/${database}${suffix}`,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(role?{Authorization:'Bearer '+token(role)}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const result=await response.json();assert.equal(response.status,expected,JSON.stringify({suffix,role,result}));return result;
}
const put=(p,role,data,expected)=>request(':commit',role,{writes:[{update:{name:database+'/'+p,fields:fields(data)}}]},expected);

let checks=0;
const get=async(p,role,status=200)=>{await request('/'+p,role,null,status);checks++;};
const write=async(p,role,data,status=200)=>{await put(p,role,data,status);checks++;};

await set('staffProfiles/staff@chula.ac.th',{email:'staff@chula.ac.th',role:'1'});
for(const id of ['news','downloads','organizationCatalog','orgStructure','unrelated']){
 await set('publicCache/'+id,{items:[]});await set('system/cache/entries/'+id,{items:[]});
}
for(const p of ['newsItems/item','content/main/news/item'])await set(p,{status:'published'});
for(const p of ['organizationCatalog/item','organizations/main/catalog/item'])await set(p,{status:'active'});
const matrix=[];
for(const content of ['legacy','grouped-v1'])for(const organizations of ['legacy','grouped-v1'])for(const contentPaused of [false,true])for(const organizationsPaused of [false,true]){
 await set('system/migrations/layout/content',{activeLayout:content,writesPaused:contentPaused});
 await set('system/migrations/layout/organizations',{activeLayout:organizations,writesPaused:organizationsPaused});
 for(const [ids,layout,paused] of [[['news','downloads'],content,contentPaused],[['organizationCatalog','orgStructure'],organizations,organizationsPaused]]){
  for(const id of ids)for(const [prefix,active] of [['publicCache/',layout==='legacy'],['system/cache/entries/',layout==='grouped-v1']]){
   await get(prefix+id,null,active?200:403);
   await write(prefix+id,'staff',{items:[]},active&&!paused?200:403);
   await write(prefix+id,'member',{items:[]},403);
  }
 }
 for(const [legacy,target,layout,paused,status]of [['newsItems/item','content/main/news/item',content,contentPaused,'published'],['organizationCatalog/item','organizations/main/catalog/item',organizations,organizationsPaused,'active']]){
  for(const [p,active]of [[legacy,layout==='legacy'],[target,layout==='grouped-v1']]){
   await get(p,null,active?200:403);await write(p,'staff',{status},active&&!paused?200:403);
  }
 }
 // Existing unrelated caches retain their permissions; no new target cache is opened.
 await get('publicCache/unrelated',null);
 await write('publicCache/unrelated','staff',{items:[]});
 await get('system/cache/entries/unrelated',null,403);
 await write('system/cache/entries/unrelated','staff',{items:[]},403);
 matrix.push({content,organizations,contentPaused,organizationsPaused});
}
for(const cohort of ['content','organizations'])await write('system/migrations/layout/'+cohort,'staff',{activeLayout:'legacy',writesPaused:false},403);
const result={scope:'combined content and organization rules',states:matrix.length,checks,productionWrites:0,result:'passed'};
await writeFile('.local/combined-rehearsal/result.json',JSON.stringify({...result,matrix},null,2)+'\n');
console.log(JSON.stringify(result));
