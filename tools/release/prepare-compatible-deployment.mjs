// Build a private deployment overlay from a verified immutable candidate.
import {readFile,writeFile,mkdir,cp} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {verifyRelease} from '../migrations/verify-release-candidate.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const project='departmentwebsite-5aec1';
const [candidate,digest,capture,out]=process.argv.slice(2);
try {
 if(process.argv.length!==6||process.env.FIRESTORE_EMULATOR_HOST)throw Error('Invalid arguments');
 await verifyRelease(candidate,digest,{checkSource:true});
 const state=JSON.parse(await readFile(path.join(capture,'deployment-state.json'),'utf8'));
 const manifest=JSON.parse(await readFile(path.join(capture,'rollback-manifest.json'),'utf8'));
 for(const [file,checksum]of Object.entries(manifest.files))if(sha(await readFile(path.join(capture,file)))!==checksum)throw Error('Capture integrity mismatch');
 if(state.project!==project)throw Error('Project mismatch');
 const functions=new Map(state.functions.map(f=>[f.name.split('/').at(-1),f]));
 const env=id=>functions.get(id).serviceConfig.environmentVariables;
 const publicKey=env('pushConfig').WEB_PUSH_VAPID_PUBLIC_KEY;
 for(const id of ['testPush','dispatchMeetingPush','sendMeetingReminders'])if(env(id).WEB_PUSH_VAPID_PUBLIC_KEY!==publicKey)throw Error('Active push keys differ');
 const subject=new Set(state.functions.map(f=>f.serviceConfig.environmentVariables.WEB_PUSH_VAPID_SUBJECT));
 const appCheck=new Set(state.functions.map(f=>f.serviceConfig.environmentVariables.PUSH_ENFORCE_APP_CHECK).filter(v=>v!==undefined));
 if(subject.size!==1||appCheck.size!==1)throw Error('Parameters differ');
 const values={WEB_PUSH_VAPID_PUBLIC_KEY:publicKey,WEB_PUSH_VAPID_SUBJECT:[...subject][0],PUSH_ENFORCE_APP_CHECK:[...appCheck][0]};
 if(!/^[A-Za-z0-9_-]+={0,2}$/.test(publicKey)||!/^(mailto:|https:\/\/)[^\s"'\\]+$/.test(values.WEB_PUSH_VAPID_SUBJECT)||!['true','false'].includes(values.PUSH_ENFORCE_APP_CHECK))throw Error('Unsafe parameter encoding');
 const require=createRequire(import.meta.url);
 const auth=require(path.resolve(path.dirname(process.execPath),'../lib/node_modules/firebase-tools/lib/auth.js'));
 const account=auth.getProjectDefaultAccount(process.cwd());
 const token=(await auth.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform'])).access_token;
 const response=await fetch(`https://secretmanager.googleapis.com/v1/projects/${project}/secrets/WEB_PUSH_VAPID_PRIVATE_KEY/versions/latest`,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error('Secret metadata HTTP '+response.status);
 const secret=await response.json();const version=secret.name.split('/').at(-1);
 const bindings=state.functions.flatMap(f=>f.serviceConfig.secretEnvironmentVariables||[]);
 if(secret.state!=='ENABLED'||bindings.length!==3||bindings.some(s=>s.key!=='WEB_PUSH_VAPID_PRIVATE_KEY'||s.version!==version))throw Error('Secret version changed');
 const wanted=JSON.parse(await readFile(path.join(candidate,'firestore.indexes.json'),'utf8'));
 const signature=x=>JSON.stringify([x.collectionGroup||x.name.split('/collectionGroups/')[1].split('/')[0],x.queryScope,x.fields]);
 const signatures=new Set(wanted.indexes.map(signature));
 if(state.indexes.some(x=>x.state!=='READY'||!signatures.has(signature(x)))||wanted.fieldOverrides.length)throw Error('Index deletion or field override refused');
 await mkdir(out,{mode:0o700});
 for(const file of ['firebase.json','.firebaserc','firestore.rules','firestore.indexes.json','functions'])await cp(path.join(candidate,file),path.join(out,file),{recursive:true,filter:src=>!src.split(path.sep).includes('node_modules')});
 const dotenv=Object.entries(values).map(([k,v])=>`${k}=${v}`).join('\n')+'\n';
 await writeFile(path.join(out,'functions',`.env.${project}`),dotenv,{mode:0o600,flag:'wx'});
 const files={};for(const [file,checksum]of Object.entries(JSON.parse(await readFile(path.join(candidate,'release-manifest.json'),'utf8')).manifest.artifactFiles))if(!file.startsWith('sites/')){if(sha(await readFile(path.join(out,file)))!==checksum)throw Error('Overlay mismatch');files[file]=checksum;}
 const receipt={project,releaseDigest:digest,candidate:path.resolve(candidate),capture:path.resolve(capture),files,environmentSha256:sha(dotenv),secretVersion:version,existingIndexes:state.indexes.length,totalIndexes:wanted.indexes.length,functions:state.functions.length,firestoreWrites:0};
 await writeFile(path.join(out,'deployment-overlay.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({verified:true,functions:receipt.functions,existingIndexes:receipt.existingIndexes,totalIndexes:receipt.totalIndexes,secretVersion:version,firestoreWrites:0}));
}catch(error){console.error('Overlay preparation stopped: '+error.message);process.exitCode=1;}
