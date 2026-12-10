import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {PEOPLE_PATHS,peopleCohort} from '../../functions/people-layout.js';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8304'||process.env.GCLOUD_PROJECT!=='demo-budget-meeting')throw Error('Dedicated demo emulator required');
const host=process.env.FIRESTORE_EMULATOR_HOST;
const only=process.argv.find(a=>a.startsWith('--only='))?.slice(7);
const suites=['tools/tests/test-staff-account-migration.mjs','tools/tests/test-staff-years-integration.mjs','tools/tests/test-system-admin-integration.mjs','tools/tests/test-academic-years-integration.mjs','tools/tests/test-budget-years-integration.mjs','tools/tests/test-budget-rounds-integration.mjs','tools/retention/test-emulator.mjs','tools/tests/test-auth-access-rules.mjs','tools/tests/test-system-admin-rules.mjs'];
if(only&&!suites.some(path=>path.includes(only)))throw Error('Unknown suite filter');
await mkdir('.local/people-rehearsal',{recursive:true});const results=[];
const combinations=['legacy','grouped-v1'].flatMap(identity=>['legacy','grouped-v1'].map(personnel=>({identity,personnel})));
await Promise.all(combinations.map(async({identity,personnel},index)=>{
const projects=Object.fromEntries(['demo-budget-meeting','demo-staff-accounts','demo-retention','demo-document-signers-tests'].map((id,i)=>[id,`demo-people-${index}-${i}`]));
for(const originalPath of suites){
 if(only&&!originalPath.includes(only))continue;
 const layouts={identity,personnel};
 for(const project of Object.values(projects)){
  assert((await fetch(`http://${host}/emulator/v1/projects/${project}/databases/(default)/documents`,{method:'DELETE'})).ok);
  for(const [cohort,layout]of Object.entries(layouts))assert((await fetch(`http://${host}/v1/projects/${project}/databases/(default)/documents/system/migrations/layout/${cohort}`,{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields:{activeLayout:{stringValue:layout},writesPaused:{booleanValue:false}}})})).ok);
 }
 const original=new URL('../../'+originalPath,import.meta.url);let source=await readFile(original,'utf8');
 for(const [oldId,newId]of Object.entries(projects))source=source.replaceAll(oldId,newId);
 source=source.replace(/from (['"])(\.\.?\/[^'"]+)\1/g,(_,q,spec)=>'from '+q+new URL(spec,original).href+q).replace(/new URL\((['"])(\.\.?\/[^'"]+)\1,\s*import.meta.url\)/g,(_,q,spec)=>'new URL('+q+new URL(spec,original).href+q+')');
 const active=Object.fromEntries(Object.entries(PEOPLE_PATHS).map(([key,path])=>[key,layouts[peopleCohort(key)]==='grouped-v1'?path:key]));
 if(originalPath.endsWith('-rules.mjs')){
  for(const[key,path]of Object.entries(active))if(path!==key)source=source.replaceAll(key+'/',path+'/').replaceAll("'"+key+"'","'"+path+"'").replaceAll('"'+key+'"','"'+path+'"');
 }else{
  source="import {peopleDatabase} from '../../functions/people-layout.js';\n"+source.replaceAll('db=getFirestore(app)','db=await peopleDatabase(getFirestore(app))');
  if(originalPath.includes('staff-account-migration')){
   source='const migrationPaths='+JSON.stringify(active)+';const migrationPath=p=>{const key=p.split("/")[0];return (migrationPaths[key]||key)+p.slice(key.length).replace(/^(\\/[^/]+)\\/applications\\//,"$1/'+(personnel==='grouped-v1'?'legacyApplications':'applications')+'/");};\n'+source;
   source=source.replace('documents/${path}', 'documents/${migrationPath(path)}');
  }
 }
 const file='.local/people-rehearsal/'+index+'-'+originalPath.split('/').at(-1);await writeFile(file,source);
 const status=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[file],{stdio:'inherit',env:process.env});child.on('error',reject);child.on('exit',resolve);});
 assert.equal(status,0,JSON.stringify({layouts,test:originalPath}));results.push({layouts,test:originalPath,status:'passed'});console.log(JSON.stringify({layouts,test:originalPath,status:'passed'}));
}
}));
await writeFile('.local/people-rehearsal/'+(only?'suites-'+only:'suites')+'.json',JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify({peopleSuites:results.length}));
