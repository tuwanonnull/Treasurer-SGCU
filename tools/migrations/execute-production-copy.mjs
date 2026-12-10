import {readFile,writeFile,mkdir,realpath,access,lstat} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createClient} from './firestore-transfer-rest.mjs';
import {verifyRelease} from './verify-release-candidate.mjs';
import {frozenSnapshot,executablePlan,applyExecutablePlan} from './production-copy.mjs';
import {jsonText} from './typed-backup.mjs';
import {transactionalCopyCommit} from './transactional-copy-commit.mjs';
const project='departmentwebsite-5aec1';
const root=fileURLToPath(new URL('../../',import.meta.url)).replace(/\/$/,'');
const [command,...args]=process.argv.slice(2),options={};
const allowed={snapshot:['candidate','release','out'],plan:['candidate','release','snapshot','backup-receipt','out'],apply:['candidate','release','snapshot','plan','plan-digest','out']};
try {
 if(!allowed[command]||process.env.FIRESTORE_EMULATOR_HOST)throw Error('Explicit production command required');
 for(let i=0;i<args.length;i+=2){const k=args[i]?.slice(2);if(!args[i]?.startsWith('--')||!allowed[command].includes(k)||!args[i+1]||Object.hasOwn(options,k))throw Error('Invalid arguments');options[k]=args[i+1];}
 if(allowed[command].some(k=>!options[k]))throw Error('Missing arguments');
 const privateBase=await realpath(path.join(root,'.local/database-transfer'));
 async function load(file){const p=await realpath(file);if(!p.startsWith(privateBase+path.sep))throw Error('Private transfer inputs required');return JSON.parse(await readFile(p,'utf8'));}
 async function save(file,value){const p=path.resolve(file);if(!p.startsWith(privateBase+path.sep))throw Error('Private transfer output required');await mkdir(path.dirname(p),{recursive:true,mode:0o700});if(!(await realpath(path.dirname(p))).startsWith(privateBase+path.sep))throw Error('Output escapes private directory');await writeFile(p,jsonText(value,2)+'\n',{mode:0o600,flag:'wx'});}
 const destination=path.resolve(options.out);
 if(!destination.startsWith(privateBase+path.sep))throw Error('Private output required');
 await mkdir(path.dirname(destination),{recursive:true,mode:0o700});
 if(!(await realpath(path.dirname(destination))).startsWith(privateBase+path.sep))throw Error('Output escapes private directory');
 await access(path.dirname(destination),2);
 try{await lstat(destination);throw Error('Output already exists');}catch(error){if(error.code!=='ENOENT')throw error;}
 if(JSON.parse(await readFile(path.join(root,'.firebaserc'),'utf8')).projects.default!==project)throw Error('Project changed');
 let token;
 const getToken=async()=>{if(!token){const require=createRequire(new URL('../../functions/package.json',import.meta.url));const cli=require(path.join(process.env.FIREBASE_TOOLS_DIR||path.resolve(path.dirname(process.execPath),'../lib/node_modules/firebase-tools'),'lib/auth.js'));const account=cli.getProjectDefaultAccount(root);token=(await cli.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform'])).access_token;}return token;};
 const backupAvailable=async receipt=>{
  const bucket=`sgcu-project-private-${project}`;
  if(receipt?.bucket!==bucket||!/^database-migration\/backups\/[a-f0-9]{64}\.tar\.gz$/.test(receipt.object||'')||!/^\d+$/.test(receipt.generation||''))throw Error('Invalid backup location');
  const headers={Authorization:'Bearer '+await getToken()};
  const response=await fetch(`https://storage.googleapis.com/storage/v1/b/${bucket}/o/${encodeURIComponent(receipt.object)}?generation=${receipt.generation}`,{headers,signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('Pinned backup unavailable');const metadata=await response.json();
  if(metadata.generation!==receipt.generation||Number(metadata.size)!==receipt.bytes)throw Error('Pinned backup mismatch');
 };
 await verifyRelease(options.candidate,options.release);
 const client=await createClient({project});
 if(command==='snapshot'){
  const snapshot=await frozenSnapshot(client,options.release);await save(options.out,snapshot);
  // A separate sealed backup is accepted by the existing restore/backup tools.
  await save(path.join(path.dirname(options.out),'source.json'),snapshot.payload.backup);
  const backup=snapshot.payload.backup;
  await save(path.join(path.dirname(options.out),'inventory.json'),{project,scope:'counts-derived-from-frozen-export',completeForScope:true,collections:backup.payload.roots.map(p=>({path:p,count:backup.payload.documents.filter(d=>d.path.startsWith(p+'/')&&d.path.split('/').length===2).length}))});
  console.log(JSON.stringify({command,documents:backup.payload.documents.length,snapshotChecksum:snapshot.checksum,firestoreWrites:0}));
 }else if(command==='plan'){
  const plan=executablePlan(await load(options.snapshot),{releaseDigest:options.release,backupReceipt:await load(options['backup-receipt'])});await backupAvailable(plan.payload.backupReceipt);await save(options.out,plan);
  console.log(JSON.stringify({command,documents:plan.payload.records.length,planDigest:plan.checksum,firestoreWrites:0}));
 }else{
  const plan=await load(options.plan),snapshot=await load(options.snapshot);
  if(plan.payload?.releaseDigest!==options.release)throw Error('Wrong release');
  await backupAvailable(plan.payload.backupReceipt);
  const post=async(method,body)=>{
   if(!['beginTransaction','batchGet','commit','rollback'].includes(method))throw Error('Unsupported transaction operation');
   const response=await fetch(`https://firestore.googleapis.com/v1/${client.database}/documents:${method}`,{method:'POST',headers:{Authorization:'Bearer '+await getToken(),'Content-Type':'application/json'},body:jsonText(body),signal:AbortSignal.timeout(30000)});
   if(!response.ok)throw Error('Transactional copy rejected');return response.json();
  };
  const commit=operations=>transactionalCopyCommit(post,operations);
  const result=await applyExecutablePlan(client,commit,plan,snapshot,{expectedChecksum:options['plan-digest']});
  await save(options.out,{...result,planDigest:plan.checksum,releaseDigest:options.release,verifiedAt:new Date().toISOString()});console.log(JSON.stringify(result));
 }
}catch{
 console.error('Production copy stopped. Check the release digest, frozen control, worker leases, fresh off-device backup and private plan. This command never unfreezes, switches layout or deletes data.');process.exitCode=1;
}
