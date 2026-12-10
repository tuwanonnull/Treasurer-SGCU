import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {loadProductionCandidate} from '../../functions/project-live/production-candidate.mjs';
import {acceptBaseline} from '../../functions/project-live/approved-baseline.mjs';
import {initializeLiveDataset,createLiveStore} from '../../functions/project-live/live-store.mjs';
import {projectDatabase} from '../../functions/project-live/layout.mjs';
import {createClient,copyPlan,verifyPlan,assertSourceUnchanged} from './firestore-transfer-rest.mjs';
import {buildPlan} from './typed-backup.mjs';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8187'||process.env.GCLOUD_PROJECT!=='demo-project-pilot')throw Error('Dedicated demo emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
const project='demo-projects-transfer',app=initializeApp({projectId:project}),db=getFirestore(app),marker=db.doc('system/migrations/layout/projects');
const candidate=await loadProductionCandidate('.local/projects-rehearsal/source'),acceptance=acceptBaseline(candidate),datasetId='year2568-initial';
const users={head:{id:'head',name:'จำลอง',role:'head'},admin:{id:'admin',name:'แอดมินจำลอง',role:'admin'}};
const options={candidate,acceptance,users,datasetId,db};
try{
 await initializeLiveDataset(options);await db.doc('projectDatasets/'+datasetId).update({active:true});
 await db.doc('projectAccess/2568/members/head').set({uid:'head',academicYear:2568,active:true,projectRole:'head',datasetId});
 await db.doc('projectSystemAdmins/admin').set({uid:'admin',email:'tuwanon.kimchiang@gmail.com',role:'admin',active:true});
 await db.doc('projectLiveConfig/2568').set({datasetId,users});await db.doc('projectBackupStatus/2568').set({datasetId,verified:true});
 const old=await createLiveStore(options),first=await old.query('head'),p=first.projects[0];
 await old.mutate('admin','commit',{projectId:p.id,version:p.version,changes:{O:'123.45'},reason:'ตรวจยอดก่อนจัดหมวด'});
 const before=await old.query('head'),history=await old.history('head'),backup=await old.backup('admin');
 const client=await createClient({project}),exported=await client.exportRoots(['projectDatasets','projectAccess','projectLiveConfig','projectBackupStatus']);
 const plan=buildPlan(exported,{targetProject:project,cohort:'projects',datasetYears:{'projectDatasets/year2568-initial':'2568'}});
 await marker.set({activeLayout:'legacy',writesPaused:true});await assert.rejects(old.query('head'),{status:503});
 assert.equal((await copyPlan(client,plan,{stopAfter:7})).complete,false);assert.equal((await copyPlan(client,plan)).complete,true);
 assert.equal((await verifyPlan(client,plan)).verified,plan.payload.records.length);assert.equal((await copyPlan(client,plan)).copied,0);
 await assertSourceUnchanged(client,exported);
 await marker.set({activeLayout:'grouped-v1',writesPaused:false});
 const grouped=await createLiveStore(options);
 assert.deepEqual(await grouped.query('head'),before);assert.deepEqual(await grouped.history('head'),history);
 const after=await grouped.backup('admin');delete backup.payload.createdAt;delete after.payload.createdAt;assert.deepEqual(after.payload,backup.payload);
 await assert.rejects(old.query('head'),{status:503});
 const scoped=await projectDatabase(db),newRequest=scoped.collection('projectDatasets').doc(datasetId).collection('projects').doc('guarded');
 await marker.set({activeLayout:'grouped-v1',writesPaused:true});
 await assert.rejects(newRequest.create({test:true}),{status:503});
 const batch=scoped.batch();batch.create(newRequest,{test:true});await assert.rejects(batch.commit(),{status:503});
 assert(!(await db.doc('projects/2568/datasets/'+datasetId+'/projects/guarded').get()).exists);
 await marker.set({activeLayout:'grouped-v1',writesPaused:false});
 await db.doc('projects/2568/members/head').update({active:false});await assert.rejects(grouped.query('head'),e=>e.status===403);
 assert.equal((await grouped.query('admin')).totalCount,407);
 await db.doc('projects/2568/members/head').update({active:true});
 const current=(await grouped.query('head')).projects[0];await grouped.mutate('head','commit',{projectId:current.id,version:current.version,changes:{O:'234.56'},reason:'ตรวจเขียนเฉพาะหมวดใหม่'});
 await assertSourceUnchanged(client,exported);
 // Direct client SDK access remains denied, for both layouts and every known child class.
 const token=[{alg:'none',typ:'JWT'},{sub:'admin',user_id:'admin',email:'tuwanon.kimchiang@gmail.com',email_verified:true,aud:project,iss:'https://securetoken.google.com/'+project,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.';
 for(const path of ['projectDatasets/'+datasetId,'projects/2568/datasets/'+datasetId,'projects/2568/members/head','projects/2568/settings/runtime','projects/2568/backupStatus/latest','projects/2568/datasets/'+datasetId+'/projects/test/changeRequests/test']){
  const url='http://127.0.0.1:8187/v1/projects/'+project+'/databases/(default)/documents/'+path;
  for(const method of ['GET','PATCH']){const r=await fetch(url,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(method==='PATCH'?{body:JSON.stringify({fields:{active:{booleanValue:true}}})}:{})});assert.equal(r.status,403);await r.text();}
 }
 const restored=await createClient({project:'demo-projects-transfer-restore'}),restore=buildPlan(exported,{targetProject:restored.project,mode:'restore'});
 await copyPlan(restored,restore);assert.equal((await verifyPlan(restored,restore)).verified,restore.payload.records.length);
 const result={projects:407,transferredDocuments:plan.payload.records.length,totalsAndVersions:'identical',historyAndBackupPayload:'identical',freezeAndStaleStore:'denied',revokedGrant:'denied',inactiveSource:'unchanged',directClientAccess:'denied',restore:'verified',productionWrites:0};
 await writeFile('.local/projects-rehearsal/transfer-result.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{await deleteApp(app);}
