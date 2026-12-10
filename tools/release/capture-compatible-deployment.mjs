// Capture current deployment configuration and pinned source archives, read-only.
import {readFile,writeFile,mkdir,realpath} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {RELEASE_FUNCTIONS} from '../migrations/release-candidate.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url)).replace(/\/$/,'');
const project='departmentwebsite-5aec1',sha=b=>createHash('sha256').update(b).digest('hex');
try {
 const [label]=process.argv.slice(2);if(process.argv.length!==3||!/^[a-z0-9-]+$/.test(label||'')||process.env.FIRESTORE_EMULATOR_HOST)throw Error('Invalid capture arguments');
 if(JSON.parse(await readFile(path.join(root,'.firebaserc'),'utf8')).projects.default!==project)throw Error('Project mismatch');
 const base=path.join(root,'.local/database-deployments');await mkdir(base,{recursive:true,mode:0o700});if(await realpath(base)!==base)throw Error('Symlink directory');
 const out=path.join(base,label);await mkdir(out,{mode:0o700});await mkdir(path.join(out,'sources'),{mode:0o700});
 const require=createRequire(new URL('../../functions/package.json',import.meta.url));const cli=require(path.join(process.env.FIREBASE_TOOLS_DIR||path.resolve(path.dirname(process.execPath),'../lib/node_modules/firebase-tools'),'lib/auth.js'));
 const account=cli.getProjectDefaultAccount(root);const token=(await cli.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform'])).access_token;
 const get=async url=>{if(!/^https:\/\/(cloudfunctions|firebaserules|firestore|cloudscheduler|storage)\.googleapis\.com\//.test(url))throw Error('Read host refused');const response=await fetch(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('Capture HTTP '+response.status);return response;};
 async function list(url,key){const rows=[];let next;do{const u=new URL(url);if(next)u.searchParams.set('pageToken',next);const page=await(await get(u.toString())).json();if(page.unreachable?.length)throw Error('Incomplete regional listing');rows.push(...(page[key]||[]));next=page.nextPageToken;}while(next);return rows;}
 const functions=await list(`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/-/functions`,'functions');
 if(JSON.stringify(functions.map(f=>f.name.split('/').at(-1)).sort())!==JSON.stringify(RELEASE_FUNCTIONS)||functions.some(f=>f.state!=='ACTIVE'))throw Error('Live function set changed');
 const release=await(await get(`https://firebaserules.googleapis.com/v1/projects/${project}/releases/cloud.firestore`)).json();
 const ruleset=await(await get('https://firebaserules.googleapis.com/v1/'+release.rulesetName)).json();
 const indexes=await list(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/collectionGroups/-/indexes`,'indexes');
 const schedulers=[];for(const region of ['asia-southeast1','us-central1'])schedulers.push(...await list(`https://cloudscheduler.googleapis.com/v1/projects/${project}/locations/${region}/jobs`,'jobs'));
 const state={project,capturedAt:new Date().toISOString(),functions,release,ruleset,indexes,schedulers};
 await writeFile(path.join(out,'deployment-state.json'),JSON.stringify(state,null,2)+'\n',{mode:0o600,flag:'wx'});
 const archives=[];const seen=new Set();
 for(const f of functions){
  const source=f.buildConfig?.sourceProvenance?.resolvedStorageSource||f.buildConfig?.source?.storageSource;
  if(!source?.bucket||!source?.object)throw Error('Source archive unavailable');
  const address=`https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(source.bucket)}/o/${encodeURIComponent(source.object)}`;
  const metadata=await(await get(address+(source.generation?'?generation='+encodeURIComponent(source.generation):''))).json();
  if(!metadata.generation||Number(metadata.size)>200*1024*1024)throw Error('Unexpected source size');
  const key=sha(Buffer.from(JSON.stringify([source.bucket,source.object,metadata.generation])));
  if(!seen.has(key)){const bytes=Buffer.from(await(await get(address+'?alt=media&generation='+encodeURIComponent(metadata.generation))).arrayBuffer());await writeFile(path.join(out,'sources',key+'.zip'),bytes,{mode:0o600,flag:'wx'});archives.push({file:'sources/'+key+'.zip',sha256:sha(bytes),bytes:bytes.length,bucket:source.bucket,object:source.object,generation:metadata.generation});seen.add(key);}
 }
 const fresh=await list(`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/-/functions`,'functions');
 const versions=rows=>JSON.stringify(rows.map(f=>[f.name,f.updateTime]).sort());if(versions(fresh)!==versions(functions))throw Error('Deployment changed during capture');
 const files={'deployment-state.json':sha(await readFile(path.join(out,'deployment-state.json'))),...Object.fromEntries(archives.map(a=>[a.file,a.sha256]))};
 const manifest={project,capturedAt:state.capturedAt,files,archives,functions:functions.map(f=>({name:f.name,updatedAt:f.updateTime,runtime:f.buildConfig?.runtime,revision:f.serviceConfig?.revision})),firestoreWrites:0};
 await writeFile(path.join(out,'rollback-manifest.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({output:out,functions:functions.length,sourceArchives:archives.length,indexes:indexes.length,schedulers:schedulers.length,firestoreWrites:0}));
}catch(error){console.error(/^Capture HTTP \d+$/.test(error.message)?error.message:'Deployment capture stopped; review credentials, live scope and source availability. No changes were made.');process.exitCode=1;}
