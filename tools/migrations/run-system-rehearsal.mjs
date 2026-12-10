import {mappings} from './database-layout.mjs';
import {SYSTEM_PATHS,SYSTEM_COHORTS} from '../../functions/system-layout.js';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {PEOPLE_PATHS,peopleCohort} from '../../functions/people-layout.js';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8305'||process.env.GCLOUD_PROJECT!=='demo-budget-meeting')throw Error('Dedicated demo emulator required');
const host=process.env.FIRESTORE_EMULATOR_HOST;
const only=process.argv.find(a=>a.startsWith('--only='))?.slice(7);
const suites=['tools/tests/test-staff-account-migration.mjs','tools/tests/test-staff-years-integration.mjs','tools/tests/test-system-admin-integration.mjs','tools/tests/test-academic-years-integration.mjs','tools/tests/test-budget-years-integration.mjs','tools/tests/test-budget-rounds-integration.mjs','tools/retention/test-emulator.mjs','tools/tests/test-auth-access-rules.mjs','tools/tests/test-system-admin-rules.mjs','tools/tests/test-visitor-rules.mjs'];
if(only&&!suites.some(path=>path.includes(only)))throw Error('Unknown suite filter');
await mkdir('.local/system-rehearsal',{recursive:true});const results=[];
const runId=Date.now().toString(36);
const combinations=['legacy','grouped-v1'].flatMap(identity=>['legacy','grouped-v1'].map(system=>({identity,personnel:identity,system})));
const outcomes=await Promise.allSettled(combinations.map(async({identity,personnel,system},index)=>{
const projects=Object.fromEntries(['demo-budget-meeting','demo-staff-accounts','demo-retention','demo-document-signers-tests'].map((id,i)=>[id,`demo-sys-${runId}-${index}-${i}`]));
for(const originalPath of suites){
 if(only&&!originalPath.includes(only))continue;
 const layouts={identity,personnel,...Object.fromEntries(SYSTEM_COHORTS.map(c=>[c,system]))};
 for(const project of Object.values(projects)){
  assert((await fetch(`http://${host}/emulator/v1/projects/${project}/databases/(default)/documents`,{method:'DELETE'})).ok);
  for(const [cohort,layout]of Object.entries(layouts))assert((await fetch(`http://${host}/v1/projects/${project}/databases/(default)/documents/system/migrations/layout/${cohort}`,{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields:{activeLayout:{stringValue:layout},writesPaused:{booleanValue:false}}})})).ok);
 }
 if(process.argv.includes('--cutover'))for(const project of Object.values(projects)){const r=await fetch(`http://${host}/v1/projects/${project}/databases/(default)/documents/system/migrations/control/runtime`,{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields:{epoch:{integerValue:'1'},writesPaused:{booleanValue:false},layouts:{mapValue:{fields:Object.fromEntries([...new Set(mappings.map(r=>r.cohort))].map(c=>[c,{stringValue:layouts[c]||'legacy'}]))}}}})});assert(r.ok);}
 const original=new URL('../../'+originalPath,import.meta.url);let source=await readFile(original,'utf8');
 for(const [oldId,newId]of Object.entries(projects))source=source.replaceAll(oldId,newId);
 source=source.replace(/from (['"])(\.\.?\/[^'"]+)\1/g,(_,q,spec)=>'from '+q+new URL(spec,original).href+q).replace(/new URL\((['"])(\.\.?\/[^'"]+)\1,\s*import.meta.url\)/g,(_,q,spec)=>'new URL('+q+new URL(spec,original).href+q+')');
 const active=Object.fromEntries(Object.entries({...PEOPLE_PATHS,...SYSTEM_PATHS}).map(([key,path])=>[key,(PEOPLE_PATHS[key]?layouts[peopleCohort(key)]:system)==='grouped-v1'?path:key]));
 if(originalPath.endsWith('-rules.mjs')){
  for(const[key,path]of Object.entries(active))if(path!==key)source=source.replaceAll(key+'/',path+'/').replaceAll("'"+key+"'","'"+path+"'").replaceAll('"'+key+'"','"'+path+'"');
 }else{
  source="import {systemDatabase} from '../../functions/system-layout.js';\nimport {peopleDatabase} from '../../functions/people-layout.js';\n"+source.replaceAll('db=getFirestore(app)','db=await systemDatabase(await peopleDatabase(getFirestore(app)))');
  if(originalPath.includes('retention/')){source='const restPaths='+JSON.stringify(active)+';const restPath=p=>{const key=p.split("/")[0];return (restPaths[key]||key)+p.slice(key.length);};\n'+source;source=source.replace('documents/${path}','documents/${restPath(path)}');}
  if(originalPath.includes('staff-account-migration')){
   source='const migrationPaths='+JSON.stringify(active)+';const migrationPath=p=>{const key=p.split("/")[0];return (migrationPaths[key]||key)+p.slice(key.length).replace(/^(\\/[^/]+)\\/applications\\//,"$1/'+(personnel==='grouped-v1'?'legacyApplications':'applications')+'/");};\n'+source;
   source=source.replace('documents/${path}', 'documents/${migrationPath(path)}');
  }
 }
 const file='.local/system-rehearsal/'+index+'-'+originalPath.split('/').at(-1);await writeFile(file,source);
 const status=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[file],{stdio:'inherit',env:process.env});child.on('error',reject);child.on('exit',resolve);});
 assert.equal(status,0,JSON.stringify({layouts,test:originalPath}));results.push({layouts,test:originalPath,status:'passed'});console.log(JSON.stringify({layouts,test:originalPath,status:'passed'}));
}
}));
const failures=outcomes.filter(r=>r.status==='rejected');if(failures.length)throw new AggregateError(failures.map(r=>r.reason),'System suites failed');
await writeFile('.local/system-rehearsal/'+(only?'suites-'+only.replace(/[^a-zA-Z0-9_-]/g,'_'):'suites')+'.json',JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify({systemSuites:results.length}));
