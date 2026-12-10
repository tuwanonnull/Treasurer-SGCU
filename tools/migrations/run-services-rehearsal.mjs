import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {SERVICE_PATHS} from '../../functions/service-layout.js';
const host=process.env.FIRESTORE_EMULATOR_HOST;
if(host!=='127.0.0.1:8302'||process.env.GCLOUD_PROJECT!=='demo-budget-meeting')throw Error('Dedicated service demo emulator required');
const base=`http://${host}/v1/projects/demo-budget-meeting/databases/(default)/documents`;
const names=['test-borrow-year-rules.mjs','test-budget-year-rules.mjs','test-budget-meeting-rules.mjs','test-budget-years-integration.mjs','test-budget-rounds-integration.mjs'];
await mkdir('.local/services-rehearsal',{recursive:true});
const results=[];
for(const layout of ['legacy','grouped-v1'])for(const name of names){
 const cleared=await fetch(`http://${host}/emulator/v1/projects/demo-budget-meeting/databases/(default)/documents`,{method:'DELETE'});assert(cleared.ok);
 const writes=['borrowing','rooms','budget'].map(cohort=>({update:{name:`projects/demo-budget-meeting/databases/(default)/documents/system/migrations/layout/${cohort}`,fields:{activeLayout:{stringValue:layout},writesPaused:{booleanValue:false}}}}));
 const seeded=await fetch(base+':commit',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer owner'},body:JSON.stringify({writes})});assert(seeded.ok,await seeded.text());
 let source=await readFile('tools/tests/'+name,'utf8');
 if(layout==='grouped-v1')for(const [legacy,path] of Object.entries(SERVICE_PATHS))source=source.replaceAll(legacy+'/',path+'/').replaceAll("'"+legacy+"'","'"+path+"'").replaceAll('"'+legacy+'"','"'+path+'"');
 const file='.local/services-rehearsal/'+name;await writeFile(file,source);
 const code=await new Promise((resolve,reject)=>{const p=spawn(process.execPath,[file],{stdio:'inherit',env:process.env});p.on('error',reject);p.on('exit',resolve);});
 assert.equal(code,0,layout+' '+name);results.push({layout,test:name,status:'passed'});
}
for(const test of ['test-services-isolation.mjs','test-services-transfer.mjs','test-services-scheduler.mjs']){
const extra=await new Promise((resolve,reject)=>{const p=spawn(process.execPath,['tools/migrations/'+test],{stdio:'inherit',env:process.env});p.on('error',reject);p.on('exit',resolve);});assert.equal(extra,0,test);results.push({test,status:'passed'});}

await writeFile('.local/services-rehearsal/result.json',JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify({suites:results.length}));
