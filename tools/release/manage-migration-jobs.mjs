import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {cloud,schedulerJobs,jobIdentity} from './migration-cloud.mjs';
import {createClient} from '../migrations/firestore-transfer-rest.mjs';
const [action,folder]=process.argv.slice(2);
try{
 if(process.argv.length!==4||!['pause','resume'].includes(action)||!path.resolve(folder).startsWith(path.resolve('.local/database-transfer')+path.sep))throw Error('Invalid arguments');
 const get=await cloud(),known=JSON.parse(await readFile('.local/database-deployments/after-compatible-2026-12-11/deployment-state.json','utf8'));
 const jobs=await schedulerJobs(get);
 if(jobs.length!==3||jobs.some(j=>!known.schedulers.some(k=>jobIdentity(k)===jobIdentity(j))))throw Error('Job configuration drift');
 if(action==='resume'){
  const client=await createClient({project:known.project});const control=await client.get('system/migrations/control/runtime');
  if(control?.fields.epoch?.integerValue!=='2'||control.fields.writesPaused?.booleanValue!==false||Object.values(control.fields.layouts?.mapValue?.fields||{}).some(v=>v.stringValue!=='grouped-v1'))throw Error('Grouped control must be open before resuming');
 }else await writeFile(path.join(folder,'schedulers-before.json'),JSON.stringify(jobs,null,2)+'\n',{mode:0o600,flag:'wx'});
 for(const job of jobs){
  const desired=action==='pause'?'PAUSED':'ENABLED';if(job.state===desired)continue;
  if(job.state!==(action==='pause'?'ENABLED':'PAUSED'))throw Error('Unexpected scheduler state');
  await get('https://cloudscheduler.googleapis.com/v1/'+job.name+':'+action,{});
 }
 const after=await schedulerJobs(get);if(after.some(j=>j.state!==(action==='pause'?'PAUSED':'ENABLED')))throw Error('Scheduler readback mismatch');
 await writeFile(path.join(folder,'schedulers-'+action+'-result.json'),JSON.stringify({action,checkedAt:new Date().toISOString(),jobs:after,firestoreWrites:0},null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({action,jobs:after.length,firestoreWrites:0}));
}catch(error){console.error(error.message);process.exitCode=1;}
