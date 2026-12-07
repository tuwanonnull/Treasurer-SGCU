import {createHash} from 'node:crypto';
import {documentFingerprint,prepareReviewedYearPatch} from './year-repair-plan.mjs';

// One transaction: a stale/missing document prevents the entire reviewed batch.
export async function applyReviewedYears(db,plan,{apply=false}={}){
 if(plan.mode!=='reviewed-not-applied'||plan.productionWritesPerformed!==false||!Array.isArray(plan.patches)||!plan.patches.length||plan.patches.length>200)throw Error('Invalid reviewed plan');
 const seen=new Set();
 for(const item of plan.patches){
  if(!/^(staffApplications|borrowAssetRequests|budgetMeetings|budgetMeetingPolls)\/[^/]+$/.test(item.path)||seen.has(item.path)||!/^25\d{2}$/.test(item.patch?.academicYear)||Object.keys(item.patch).length!==1||!/^[a-f0-9]{64}$/.test(item.expectedFingerprint))throw Error('Invalid reviewed patch');
  seen.add(item.path);
 }
 const digest=createHash('sha256').update(JSON.stringify(plan.patches)).digest('hex');
 const auditRef=db.doc('staffYearAudit/reviewed-years-'+digest);
 return db.runTransaction(async tx=>{
  const audit=await tx.get(auditRef);
  if(audit.exists)return {mode:apply?'apply':'dry-run',alreadyApplied:true,applied:0,reviewed:plan.patches.length};
  const snapshots=await tx.getAll(...plan.patches.map(item=>db.doc(item.path)));
  for(let i=0;i<snapshots.length;i++){
   const snap=snapshots[i],item=plan.patches[i];
   if(!snap.exists||documentFingerprint(snap.data())!==item.expectedFingerprint)throw Error('Reviewed document changed; no year patches written');
   const [collection,id]=item.path.split('/');
   const verified=prepareReviewedYearPatch({collection,id,academicYear:item.patch.academicYear,evidence:item.evidence},snap.data());
   if(!verified||JSON.stringify(verified.before)!==JSON.stringify(item.before))throw Error('Reviewed evidence changed; no year patches written');
  }
  if(apply){
   for(const item of plan.patches)tx.update(db.doc(item.path),item.patch);
   tx.create(auditRef,{action:'apply-reviewed-academic-years',source:'reviewed-admin-migration',createdAt:new Date(),patches:plan.patches});
  }
  return {mode:apply?'apply':'dry-run',alreadyApplied:false,reviewed:plan.patches.length,applied:apply?plan.patches.length:0};
 });
}
