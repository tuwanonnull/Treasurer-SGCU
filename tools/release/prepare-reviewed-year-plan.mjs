// Read-only: records reviewed, source-checked patches locally. It never applies them.
import {readFile,writeFile} from 'node:fs/promises';
import {createLiveRuntime} from '../project-pilot/live-runtime.mjs';
import {prepareReviewedYearPatch} from './year-repair-plan.mjs';
if(process.argv.slice(2).some(a=>a!=='--firebase-cli'))throw Error('Only --firebase-cli is supported');
const directory=new URL('../../.local/annual-access-release/',import.meta.url),review=JSON.parse(await readFile(new URL('review-plan.json',directory),'utf8'));
if(review.mode!=='review-only'||review.productionWritesPerformed!==false||review.requiresUserYearConfirmation?.length)throw Error('Complete year confirmation before preparing patches');
const targets=[...review.yearCorrections.map(r=>({...r,academicYear:r.candidateYear})),...review.confirmedLegacyYears];
const runtime=createLiveRuntime({useFirebaseCli:process.argv.includes('--firebase-cli')}),patches=[],seen=new Set();let alreadyCorrect=0;
try{
 for(const target of targets){
  if(!['staffApplications','borrowAssetRequests','budgetMeetings','budgetMeetingPolls'].includes(target.collection)||!target.id||target.id.includes('/'))throw Error('Invalid review target');
  const path=target.collection+'/'+target.id;if(seen.has(path))throw Error('Duplicate review target');seen.add(path);
  const snap=await runtime.db.doc(path).get();if(!snap.exists)throw Error('Reviewed document is missing; repeat audit');
  const patch=prepareReviewedYearPatch(target,snap.data());if(patch)patches.push(patch);else alreadyCorrect++;
 }
 const plan={mode:'reviewed-not-applied',project:'departmentwebsite-5aec1',preparedAt:new Date().toISOString(),productionWritesPerformed:false,requiredBeforeApply:'Apply only after explicit rollout authorization; re-read and compare every fingerprint in a transaction before writing any patch.',patches};
 await writeFile(new URL('reviewed-year-patches.json',directory),JSON.stringify(plan,null,2)+'\n',{mode:0o600});
 console.log(JSON.stringify({mode:plan.mode,patchCount:patches.length,alreadyCorrect,productionWritesPerformed:false}));
}finally{await runtime.close();}
