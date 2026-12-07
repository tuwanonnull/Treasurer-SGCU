// Dry-run by default. Ambiguous years stop apply before any initial writes.
import {createRequire} from 'node:module';
import {auditAnnualAccess} from '../release/annual-access-audit.mjs';
const args=process.argv.slice(2),project=args.find(a=>a.startsWith('--project='))?.slice(10),apply=args.includes('--apply'),cli=args.includes('--firebase-cli');
if(!project||args.some(a=>!['--apply','--firebase-cli'].includes(a)&&!a.startsWith('--project=')))throw Error('Usage: node tools/migrations/backfill-service-year-access.mjs --project=PROJECT [--apply] [--firebase-cli]');
if(process.env.FIRESTORE_EMULATOR_HOST&&!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST))throw Error('Only loopback emulators supported');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {FieldValue}=require('firebase-admin/firestore');
let db,close;
if(cli){
 if(project!=='departmentwebsite-5aec1')throw Error('Firebase CLI credentials are supported only for the explicit production project');
 const {createLiveRuntime}=await import('../project-pilot/live-runtime.mjs');const runtime=createLiveRuntime({useFirebaseCli:true});db=runtime.db;close=runtime.close;
}else{
 const {initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');const app=initializeApp({projectId:project});db=getFirestore(app);close=()=>deleteApp(app);
}
const inspect=rows=>auditAnnualAccess({staffProfiles:rows});
let inspected=0,planned=0,applied=0,unresolved=0;
try{
 const snapshot=await db.collection('staffProfiles').get();
 const audit=inspect(snapshot.docs.map(doc=>({id:doc.id,data:doc.data()})));
 inspected=snapshot.size;planned=audit.plans.length;unresolved=audit.issues.length;
 if(apply&&unresolved)throw Error('Ambiguous staff years require review; no profiles written');
 if(apply)for(const plan of audit.plans){
  const changed=await db.runTransaction(async tx=>{
   const ref=db.collection('staffProfiles').doc(plan.id),snap=await tx.get(ref);if(!snap.exists)return false;
   const data=snap.data(),current=inspect([{id:snap.id,data}]);
   if(current.issues.length)throw Error('Profile year changed to an ambiguous value; stopped safely');
   const patch=current.plans[0]?.fields;if(!patch)return false;
   const before=Object.fromEntries(Object.keys(patch).map(field=>[field,data[field]??null]));
   tx.update(ref,patch);
   tx.set(db.collection('staffYearAudit').doc(),{action:'backfill-service-year-access',path:ref.path,before,previousFields:Object.keys(patch).filter(field=>Object.hasOwn(data,field)),after:patch,source:'admin-migration',createdAt:FieldValue.serverTimestamp()});
   return true;
  });if(changed)applied++;
 }
 console.log(JSON.stringify({project,mode:apply?'apply':'dry-run',inspected,planned,applied,unresolved}));
}catch(error){console.error(JSON.stringify({project,mode:apply?'apply':'dry-run',inspected,planned,applied,unresolved,error:error.message}));process.exitCode=1;}
finally{await close();}
