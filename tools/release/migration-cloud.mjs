import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
export const project='departmentwebsite-5aec1';
export async function cloud(){
 if(process.env.FIRESTORE_EMULATOR_HOST||JSON.parse(await readFile('.firebaserc','utf8')).projects.default!==project)throw Error('Production project mismatch');
 const require=createRequire(import.meta.url),auth=require(path.resolve(path.dirname(process.execPath),'../lib/node_modules/firebase-tools/lib/auth.js'));
 const account=auth.getProjectDefaultAccount(process.cwd());
 const token=(await auth.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform'])).access_token;
 return async(url,body)=>{
  if(!/^https:\/\/(cloudfunctions|firebaserules|firestore|cloudscheduler|run)\.googleapis\.com\//.test(url))throw Error('Unexpected host');
  if(body&&!url.endsWith('/documents:commit')&&!/^https:\/\/cloudscheduler\.googleapis\.com\/v1\/projects\/departmentwebsite-5aec1\/locations\/(asia-southeast1|us-central1)\/jobs\/firebase-schedule-[A-Za-z0-9-]+:(pause|resume)$/.test(url))throw Error('Mutation outside control scope');
  const r=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error('Cloud HTTP '+r.status);return r.json();
 };
}
export async function listCloud(get,url,key){const rows=[];let next;do{const u=new URL(url);if(next)u.searchParams.set('pageToken',next);const p=await get(u.toString());if(p.unreachable?.length)throw Error('Incomplete regional listing');rows.push(...(p[key]||[]));next=p.nextPageToken;}while(next);return rows;}
export async function schedulerJobs(get){const result=[];for(const region of ['asia-southeast1','us-central1'])result.push(...await listCloud(get,`https://cloudscheduler.googleapis.com/v1/projects/${project}/locations/${region}/jobs`,'jobs'));return result;}
export const jobIdentity=j=>JSON.stringify([j.name,j.schedule,j.timeZone,j.retryConfig,j.attemptDeadline,j.httpTarget,j.pubsubTarget]);
export async function verifyBackend(get,candidate){
 const known=JSON.parse(await readFile('.local/database-deployments/after-compatible-2026-12-11/deployment-state.json','utf8'));
 const functions=await listCloud(get,`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/-/functions`,'functions');
 if(functions.length!==15||functions.some(f=>f.state!=='ACTIVE'||!known.functions.some(k=>k.name===f.name&&k.updateTime===f.updateTime)||f.serviceConfig.timeoutSeconds>300))throw Error('Deployed functions changed');
 const services=await Promise.all(functions.map(f=>get('https://run.googleapis.com/v2/'+f.serviceConfig.service)));
 for(let i=0;i<services.length;i++){
  const s=services[i],revision=functions[i].serviceConfig.revision,traffic=s.trafficStatuses||[];
  if(s.reconciling||!traffic.length||traffic.reduce((n,t)=>n+(t.percent||0),0)!==100||traffic.some(t=>((t.percent||0)>0||t.tag)&&t.revision!==revision))throw Error('Old Cloud Run revision may still receive traffic');
 }
 const release=await get(`https://firebaserules.googleapis.com/v1/projects/${project}/releases/cloud.firestore`),rules=await get('https://firebaserules.googleapis.com/v1/'+release.rulesetName);
 const sha=b=>createHash('sha256').update(b).digest('hex');
 if(rules.source.files.length!==1||sha(rules.source.files[0].content)!==sha(await readFile(path.join(candidate,'firestore.rules'))))throw Error('Rules changed');
 const oldManifest=JSON.parse(await readFile('.local/database-releases/pages-1796927555670/release-manifest.json','utf8')).manifest;
 const newManifest=JSON.parse(await readFile(path.join(candidate,'release-manifest.json'),'utf8')).manifest;
 for(const [file,hash]of Object.entries(oldManifest.artifactFiles))if((file.startsWith('functions/')||file==='firestore.rules'||file==='firestore.indexes.json')&&newManifest.artifactFiles[file]!==hash)throw Error('Candidate backend differs');
 const indexes=await listCloud(get,`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/collectionGroups/-/indexes`,'indexes');
 const expected=JSON.parse(await readFile(path.join(candidate,'firestore.indexes.json'),'utf8')).indexes;
 const signature=i=>JSON.stringify([i.collectionGroup||i.name.split('/collectionGroups/')[1].split('/')[0],i.queryScope,i.fields]);
 if(indexes.length!==expected.length||indexes.some(i=>i.state!=='READY'||!expected.some(e=>signature(e)===signature(i))))throw Error('Indexes changed or not ready');
 const jobs=await schedulerJobs(get);
 if(jobs.length!==3||jobs.some(j=>j.state!=='PAUSED'||!known.schedulers.some(k=>jobIdentity(k)===jobIdentity(j))))throw Error('Schedulers must be paused and unchanged');
 return {functions:15,indexes:indexes.length,pausedSchedulers:3};
}
