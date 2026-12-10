import {peopleSelection,peopleLogicalPath} from './people-layout.js';
import {livePosition} from './retention-policy.js';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';

export const accountSchemaVersion = 1;
const emailOf = value => String(value || '').trim().toLowerCase();
const positionId = p => createHash('sha256').update(p.sourceApplicationId ? 'request:'+p.sourceApplicationId : 'code:'+p.code).digest('hex').slice(0,32);
const fail = message => { throw new Error(message); };

// No new grants are inferred from an old approved request. The actual profile
// remains the authority during the compatibility period.
export function buildStaffAccount({user,profile=null,applications=[]}) {
 if (!user?.uid || !user.email) fail('missing-auth-account');
 const email=emailOf(user.email);
 if(profile?.email && emailOf(profile.email)!==email) fail('profile-email-conflict');
 for(const {data} of applications){
  if(emailOf(data.applicantEmail)!==email) fail('application-email-conflict');
  if(data.applicantUid && data.applicantUid!==user.uid) fail('application-uid-conflict');
 }
 const raw=Array.isArray(profile?.positions)?profile.positions:profile?.positionCode?[{
  name:profile.position||'',code:profile.positionCode,academicYear:profile.academicYear||'',
  sourceApplicationId:profile.sourceApplicationId||'',allowedPages:profile.allowedPages||[],
  yy:profile.positionCodeYY||profile.divisionCodeYY||'',zz:profile.positionCodeZZ||'',
  ...(profile.revokedAt?{revokedAt:profile.revokedAt}:{}),...(profile.active===false?{active:false}:{})
 }]:[];
 const positions=new Map();
 for(const p of raw){
  if(!p || (!p.sourceApplicationId&&!p.code)) fail('position-without-stable-id');
  const id=positionId(p);
  if(positions.has(id)) fail('duplicate-position-source');
  const coded=/^SGCU(\d{2})\.10\./.exec(p.code||'');
  const inferredYear=coded?'25'+coded[1]:'';
  if(p.academicYear && inferredYear && String(p.academicYear)!==inferredYear) fail('position-year-conflict');
  positions.set(id,{...p,academicYear:p.academicYear||inferredYear||null,
   sourceApplicationId:p.sourceApplicationId||null,
   assignmentState:livePosition(p)?'active':'inactive',
   schemaVersion:accountSchemaVersion});
 }
 const requests=new Map(applications.map(({id,data})=>[id,{...data,accountUid:user.uid,schemaVersion:accountSchemaVersion}]));
 return {account:{uid:user.uid,email,displayName:profile?.name||user.displayName||'',
  nickname:profile?.nick||'',disabled:user.disabled===true,legacyProfilePath:'staffProfiles/'+email,
  compatibilityMode:'legacy-authority',schemaVersion:accountSchemaVersion,
  positionCount:positions.size,applicationCount:requests.size},positions,requests};
}

// Read current legacy records inside the transaction: retries and out-of-order
// Firestore events cannot restore an older grant or application status.
export async function syncStaffAccount({db,auth,email,timestamp,dryRun=false,verify=false}) {
 email=emailOf(email);
 if(!email)fail('missing-email');
 const user=await auth.getUserByEmail(email);
 if(emailOf(user.email)!==email)fail('auth-email-conflict');
 const accountRef=db.collection('staffAccounts').doc(user.uid);
 return db.runTransaction(async tx=>{
  const profile=await tx.get(db.collection('staffProfiles').doc(email));
  const applications=await tx.get(db.collection('staffApplications').where('applicantEmail','==',email));
  const existingAccount=await tx.get(accountRef);
  const existingPositions=await tx.get(accountRef.collection('positions'));
  const existingRequests=await tx.get(accountRef.collection('applications'));
  if(existingAccount.exists && existingAccount.data().email!==email)fail('account-email-change-needs-review');
  const model=buildStaffAccount({user,profile:profile.exists?profile.data():null,applications:applications.docs.map(d=>({id:d.id,data:d.data()}))});
  model.account.legacyProfilePath=db.collection('staffProfiles').doc(email).path;
  const operations=[{ref:accountRef,data:model.account}];
  for(const [id,data] of model.positions)operations.push({ref:accountRef.collection('positions').doc(id),data});
  for(const [id,data] of model.requests)operations.push({ref:accountRef.collection('applications').doc(id),data});
  for(const doc of existingPositions.docs)if(!model.positions.has(doc.id)&&doc.data().assignmentState!=='removed')operations.push({ref:doc.ref,data:{...doc.data(),assignmentState:'removed'}});
  for(const doc of existingRequests.docs)if(!model.requests.has(doc.id)&&!doc.data().deletedFromLegacy)operations.push({ref:doc.ref,data:{...doc.data(),deletedFromLegacy:true}});
  if(verify){
   const actual=new Map([[accountRef.path,existingAccount],...existingPositions.docs.map(d=>[d.ref.path,d]),...existingRequests.docs.map(d=>[d.ref.path,d])]);
   for(const op of operations){const {syncedAt,...stored}=actual.get(op.ref.path)?.data()||{};if(!isDeepStrictEqual(stored,op.data))fail('account-verification-mismatch')}
  }
  if(operations.length>450)fail('account-too-large-for-atomic-migration');
  if(!dryRun&&!verify){const at=timestamp();for(const op of operations)tx.set(op.ref,{...op.data,syncedAt:at});}
  return {uid:user.uid,positions:model.positions.size,applications:model.requests.size,writes:dryRun||verify?0:operations.length};
 });
}

export async function reconcileStaffAccounts({db,auth,timestamp}) {
 const stateRef=db.collection('staffAccountSyncState').doc(peopleSelection(db)?.personnel==='grouped-v1'?'source-personnel-grouped-v1':'source');
 const [state,profiles,applications]=await Promise.all([stateRef.get(),db.collection('staffProfiles').get(),db.collection('staffApplications').get()]);
 const previous=state.data()?.fingerprints||{},next={},changed=new Set();
 for(const doc of [...profiles.docs,...applications.docs]){
  const email=peopleLogicalPath(doc.ref.parent.path)==='staffProfiles'?doc.id:doc.data().applicantEmail;
  if(!email)continue;
  const key=createHash('sha256').update(doc.ref.path).digest('hex');
  next[key]={email,version:doc.updateTime.toDate().toISOString()+':'+doc.updateTime.nanoseconds};
  if(JSON.stringify(previous[key])!==JSON.stringify(next[key]))changed.add(email);
 }
 for(const [key,item] of Object.entries(previous))if(!next[key])changed.add(item.email);
 for(const email of changed){
  try{await syncStaffAccount({db,auth,email,timestamp});}
  catch(error){
   const reason=error.code||error.message;
   if(!['auth/user-not-found','application-uid-conflict','profile-email-conflict','account-email-change-needs-review','position-year-conflict','duplicate-position-source','position-without-stable-id','account-too-large-for-atomic-migration'].includes(reason))throw error;
   await db.collection('staffAccountMigrationIssues').doc(encodeURIComponent(email)).set({email,reason,updatedAt:timestamp()});
  }
 }
 await stateRef.set({fingerprints:next,updatedAt:timestamp(),changedAccounts:changed.size});
 return {changedAccounts:changed.size};
}
