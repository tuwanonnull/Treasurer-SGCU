// Dry-run by default. Uses Application Default Credentials; never reads browser tokens.
import {createRequire} from 'node:module';
import {deriveBorrowAcademicYears} from '../../functions/borrow-year-access.js';
const args=process.argv.slice(2),project=args.find(a=>a.startsWith('--project='))?.slice(10),apply=args.includes('--apply');
if(!project||args.some(a=>a!=='--apply'&&!a.startsWith('--project=')))throw Error('Usage: node tools/migrations/backfill-borrow-year-access.mjs --project=PROJECT [--apply]');
if(process.env.FIRESTORE_EMULATOR_HOST&&!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST))throw Error('Only loopback emulators supported');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const app=initializeApp({projectId:project}),db=getFirestore(app);
const positionsOf=p=>Array.isArray(p.positions)&&p.positions.length?p.positions:p.positionCode?[{...(p.active===false?{active:false}:{}),...(p.revoked===true?{revoked:true}:{}),...(p.revokedAt?{revokedAt:p.revokedAt}:{}),code:p.positionCode,name:p.position,academicYear:p.academicYear,allowedPages:p.allowedPages||[]}]:[];
let inspected=0,changed=0,unresolved=0;
try{
 const refs=await db.collection('staffProfiles').listDocuments();
 for(const ref of refs){
  await db.runTransaction(async tx=>{
   const snap=await tx.get(ref);if(!snap.exists)return;
   const data=snap.data(),positions=positionsOf(data),years=deriveBorrowAcademicYears(positions);
   const unknown=positions.some(p=>!p.academicYear&&!/^SGCU\d{2}[.]/.test(p.code||''));
   // Counts are assigned outside the retryable callback via the return value.
   return {data,years,unknown};
  }).then(async result=>{
   if(!result)return;inspected++;if(result.unknown)unresolved++;
   if(JSON.stringify(result.data.borrowAcademicYears)===JSON.stringify(result.years))return;
   changed++;
   if(apply)await db.runTransaction(async tx=>{
    const snap=await tx.get(ref);if(!snap.exists)return;
    const data=snap.data(),years=deriveBorrowAcademicYears(positionsOf(data));
    tx.update(ref,{borrowAcademicYears:years});
    tx.set(db.collection('staffYearAudit').doc(),{action:'backfill-borrow-year-access',path:ref.path,years,source:'admin-migration',createdAt:FieldValue.serverTimestamp()});
   });
  });
 }
 console.log(JSON.stringify({project,mode:apply?'apply':'dry-run',inspected,changed,unresolved}));
}finally{await deleteApp(app);}
