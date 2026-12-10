import {readFile,writeFile,realpath,access} from 'node:fs/promises';
import path from 'node:path';
import {cloud,verifyBackend,project} from './migration-cloud.mjs';
import {verifyPublishedStage,verifyWebCompatibility} from './verify-published-stage.mjs';
import {verifyRelease} from '../migrations/verify-release-candidate.mjs';
import {createClient} from '../migrations/firestore-transfer-rest.mjs';
import {controlPlan,applyControlPlan} from './production-control.mjs';
const [mode,action,folder,expectedDigest]=process.argv.slice(2);
try{
 if(!['plan','apply'].includes(mode)||!['initialize','freeze','stage-grouped','open-grouped'].includes(action)||process.argv.length!==(mode==='apply'?6:5))throw Error('Invalid arguments');
 const base=await realpath('.local/database-transfer'),run=await realpath(folder);
 if(!run.startsWith(base+path.sep))throw Error('Private run folder required');
 const output=path.join(run,action+(mode==='apply'?'-result':'-plan')+'.json');
 try{await access(output);throw Error('Output already exists');}catch(error){if(error.code!=='ENOENT')throw error;}
 const config=JSON.parse(await readFile(path.join(run,'control-config.json'),'utf8'));
 await verifyRelease(config.candidate,config.releaseDigest);
 const publishedCandidate=config.publishedCandidate||config.candidate;
 await verifyRelease(publishedCandidate,config.publishedReleaseDigest||config.releaseDigest);
 await verifyWebCompatibility(config.candidate,publishedCandidate);
 const get=await cloud();await verifyBackend(get,config.candidate);
 const website=await verifyPublishedStage(publishedCandidate,action==='open-grouped'?'grouped':'managed');
 const client=await createClient({project});
 const options={releaseDigest:config.releaseDigest};
 if(['stage-grouped','open-grouped'].includes(action)){
  options.copy=JSON.parse(await readFile(path.join(run,'frozen/copy-plan.json'),'utf8'));
  options.snapshot=JSON.parse(await readFile(path.join(run,'frozen/frozen-source.json'),'utf8'));
  const result=JSON.parse(await readFile(path.join(run,'frozen/copy-result.json'),'utf8'));
  if(!result.complete||!result.sourceUnchanged||result.planDigest!==options.copy.checksum)throw Error('Verified copy result required');
 }
 let result;
 if(mode==='plan'){
  result=await controlPlan(client,action,options);
 }else{
  const plan=JSON.parse(await readFile(path.join(run,action+'-plan.json'),'utf8'));
  if(plan.checksum!==expectedDigest||plan.payload.action!==action||plan.payload.releaseDigest!==config.releaseDigest)throw Error('Reviewed plan mismatch');
  if(Date.now()-Date.parse(plan.payload.createdAt)>600000)throw Error('Control plan expired');
  result=await applyControlPlan(client,writes=>{
   if(Date.now()-Date.parse(plan.payload.createdAt)>600000)throw Error('Control plan expired during verification');
   return get(`https://firestore.googleapis.com/v1/${client.database}/documents:commit`,{writes});
  },plan,options);
 }
 await writeFile(output,JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({mode,action,...(mode==='plan'?{planDigest:result.checksum,writes:result.payload.writes.length}:result),publishedStage:website.stage}));
}catch(error){console.error('Control stopped: '+error.message);process.exitCode=1;}
