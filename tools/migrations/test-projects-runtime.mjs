import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {loadProductionCandidate,sha256} from '../../functions/project-live/production-candidate.mjs';
import {acceptBaseline} from '../../functions/project-live/approved-baseline.mjs';
import {initializeLiveDataset,createLiveStore} from '../../functions/project-live/live-store.mjs';
import {projectDatabase} from '../../functions/project-live/layout.mjs';
import {createProjectRuntime} from '../../functions/project-live/runtime.mjs';
import {createProjectService} from '../../functions/project-live/service.mjs';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8187'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9197'||process.env.GCLOUD_PROJECT!=='demo-project-pilot')throw Error('Dedicated emulators required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore'),{getAuth}=require('firebase-admin/auth');
const project='demo-project-pilot',app=initializeApp({projectId:project}),raw=getFirestore(app),auth=getAuth(app);
const candidate=await loadProductionCandidate('.local/projects-rehearsal/source'),acceptance=acceptBaseline(candidate),datasetId='year2568-runtime';
const users={head:{id:'head',role:'head',name:'เหรัญญิกจำลอง'},admin:{id:'admin',role:'admin',name:'แอดมินจำลอง'}};
const source=JSON.stringify({candidate,acceptance}),hash=sha256(source),object='project-live/sources/'+hash+'.json';
const objects=new Map([[object,source]]);let corrupt=false;
const bucket={file(name){return {async save(bytes,options){assert.equal(options.preconditionOpts.ifGenerationMatch,0);assert(!objects.has(name));objects.set(name,bytes);},async download(){assert(objects.has(name));return [Buffer.from(corrupt&&name.includes('/backups/')?'{}':objects.get(name))];}};}};
try{
 const marker=raw.doc('system/migrations/layout/projects');await marker.set({activeLayout:'grouped-v1',writesPaused:false});
 const db=await projectDatabase(raw);
 await initializeLiveDataset({db,candidate,acceptance,users,datasetId});await db.collection('projectDatasets').doc(datasetId).update({active:true});
 await db.collection('projectLiveConfig').doc('2568').set({datasetId,users,sourceObject:object,sourceObjectSha256:hash});
 await db.collection('projectAccess').doc('2568').collection('members').doc('head').set({uid:'head',academicYear:2568,active:true,projectRole:'head',datasetId});
 await db.collection('projectSystemAdmins').doc('admin').set({uid:'admin',role:'admin',active:true,email:'tuwanon.kimchiang@gmail.com'});
 for(const [uid,email]of [['head','6534324223@student.chula.ac.th'],['admin','tuwanon.kimchiang@gmail.com']])await auth.createUser({uid,email,emailVerified:true,password:'Local-rehearsal-4931'});
 const tokens={};
 for(const [uid,email]of [['head','6534324223@student.chula.ac.th'],['admin','tuwanon.kimchiang@gmail.com']]){
  const response=await fetch('http://127.0.0.1:9197/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'Local-rehearsal-4931',returnSecureToken:true,tenantId:undefined})});
  assert.equal(response.status,200);tokens[uid]=(await response.json()).idToken;
 }
 const rt=await createProjectRuntime({db:raw,auth,bucket}),service=createProjectService(rt);
 const call=uid=>service.handle({authorization:'Bearer '+tokens[uid],method:'GET',action:''});
 assert.equal((await call('head')).totalCount,407);assert.equal((await call('admin')).user.role,'admin');
 await auth.updateUser('head',{disabled:true});await assert.rejects(call('head'),e=>e.status===401||e.status===403);await auth.updateUser('head',{disabled:false});
 await auth.updateUser('head',{emailVerified:false});await assert.rejects(call('head'),e=>e.status===401||e.status===403);await auth.updateUser('head',{emailVerified:true});
 const store=await createLiveStore(await rt.loadOptions()),backup=await store.backup('admin');
 const status=await rt.saveBackup(backup);assert(status.verified);assert.equal((await raw.doc('projects/2568/backupStatus/latest').get()).data().checksum,backup.checksum);assert(!(await raw.doc('projectBackupStatus/2568').get()).exists);
 corrupt=true;await assert.rejects(rt.saveBackup(backup));corrupt=false;
 assert.equal((await raw.doc('projects/2568/backupStatus/latest').get()).data().object,status.object);
 await marker.set({activeLayout:'grouped-v1',writesPaused:true});await assert.rejects(createProjectRuntime({db:raw,auth,bucket}),{status:503});await assert.rejects(call('admin'),{status:503});
 await marker.set({activeLayout:'legacy',writesPaused:false});await assert.rejects(call('admin'),{status:503});
 const result={auth:'real Auth Emulator tokens and account reload',disabledAndUnverified:'denied',backup:'create-only and verified read-back',corruptBackup:'rejected without success status',staleRuntimeAndFreeze:'denied',storage:'in-memory isolated test double; no network',productionWrites:0};
 await writeFile('.local/projects-rehearsal/runtime-result.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{await deleteApp(app);}
