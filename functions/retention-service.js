import {SYSTEM_PATHS,systemCohort,systemLogicalPath,systemSelection} from './system-layout.js';
import {PEOPLE_PATHS,peopleCohort,peopleLogicalPath} from './people-layout.js';
import {SERVICE_PATHS,serviceCohort,serviceRecordType,serviceCollections} from './service-layout.js';
import {createHash,randomUUID} from 'node:crypto';
import {COLLECTIONS, AUDIT_COLLECTIONS, POLICY_VERSION, recordDeadline, staffDeadline, millis, held, canRenew, isTreasurer, positionYear, addMonths, DAY} from './retention-policy.js';
import {positionsOf, derive} from './staff-year-mutations.js';
import {organizationCollections} from './organization-layout.js';
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const hash=value=>createHash('sha256').update(value).digest('hex');
const configRef=db=>db.collection('retentionSettings').doc('policy');
const idFor=(email,p)=>hash(email+'|'+(p.sourceApplicationId||p.code));
const representativeType='organizationRepresentativeApplications';
const groupedRepresentatives='organizations/main/representativeApplications';
const recordType=path=>path.startsWith(groupedRepresentatives+'/')&&path.split('/').length===4?representativeType:serviceRecordType(peopleLogicalPath(systemLogicalPath(path)));
const migratedType=type=>type===representativeType||!!serviceCohort(type)||!!peopleCohort(type)||!!systemCohort(type);
const retentionPath=async(db,tx,type)=>(peopleCohort(type)||systemCohort(type))?db.collection(type).path:type===representativeType?(await organizationCollections(db,tx)).representatives:serviceCohort(type)?(await serviceCollections(db,tx,serviceCohort(type)))[type]:type;
export async function actorFrom(header,{auth,db}) {
  if(!/^Bearer [^\s]+$/.test(header||'')) fail(401,'กรุณาเข้าสู่ระบบ');
  let token,user;try{token=await auth.verifyIdToken(header.slice(7),true);user=await auth.getUser(token.uid);}catch{fail(401,'กรุณาเข้าสู่ระบบใหม่');}
  if(user.disabled||!user.emailVerified||token.email_verified!==true||user.email?.toLowerCase()!==token.email?.toLowerCase())fail(403,'บัญชีไม่พร้อมใช้งาน');
  return {uid:user.uid,email:user.email.toLowerCase()};
}
async function permissions(tx,db,actor) {
  const [registry,profile]=await Promise.all([tx.get(db.collection('systemAccess').doc('administrators')),tx.get(db.collection('staffProfiles').doc(actor.email))]);
  return {admin:registry.data()?.members?.some(m=>m.uid===actor.uid&&m.email===actor.email)===true,profile:profile.data()};
}
function audit(tx,db,path,reason,at,result='deleted') {
  // Hash identifiers because some legacy document IDs contain email addresses.
  tx.create(db.collection('retentionAudit').doc(),{collection:recordType(path),recordId:hash(path),reason,result,at,policyVersion:POLICY_VERSION});
}
async function mirrorRefs(tx,db,email,applicationIds=[],positionKeys=[]) {
  const refs=[];
  const accounts=await tx.get(db.collection('staffAccounts').where('email','==',email).limit(2));
  for(const account of accounts.docs){
    for(const name of ['positions','applications']){
      const children=await tx.get(account.ref.collection(name));
      for(const doc of children.docs){const d=doc.data();if(name==='applications'?applicationIds.includes(doc.id):positionKeys.includes(d.sourceApplicationId||d.code))refs.push(doc.ref);}
    }
  }
  return refs;
}
export async function processStaff(db,ref,{now=Date.now(),preview=false}={}) {
  return db.runTransaction(async tx=>{
    const cfg=(await tx.get(configRef(db))).data();
    if(!cfg || millis(cfg.legacyStartedAt)===null || (!preview && cfg.mode!=='enabled'))return {state:'disabled'};
    const snap=await tx.get(ref);if(!snap.exists)return {state:'missing'};
    const profile=snap.data(),positions=positionsOf(profile),applications=new Map();
    const legacyApplications=await tx.get(db.collection('staffApplications').where('applicantEmail','==',ref.id));
    for(const doc of legacyApplications.docs)applications.set(doc.id,doc.data());
    for(const p of positions)if(p.sourceApplicationId){const a=await tx.get(db.collection('staffApplications').doc(p.sourceApplicationId));applications.set(p.sourceApplicationId,a.data());}
    const rows=positions.map(p=>({p,decision:staffDeadline(p,applications.get(p.sourceApplicationId)||legacyApplications.docs.find(a=>a.data().approvedPositionCode===p.code)?.data(),profile,cfg,now)}));
    if(preview)return {state:'preview',rows:rows.map(({p,decision})=>({code:p.code,year:positionYear(p),...decision}))};
    const removed=rows.filter(r=>r.decision.state==='delete');
    const removedCodes=removed.map(r=>r.p.code);
    const applicationIds=[...new Set([...removed.map(r=>r.p.sourceApplicationId).filter(Boolean),...legacyApplications.docs.filter(a=>removedCodes.includes(a.data().approvedPositionCode)).map(a=>a.id)])].filter(id=>!rows.some(r=>r.decision.state!=='delete'&&(r.p.sourceApplicationId===id||r.p.code===applications.get(id)?.approvedPositionCode)));
    const mirrors=removed.length?await mirrorRefs(tx,db,ref.id,applicationIds,removed.map(r=>r.p.sourceApplicationId||r.p.code)):[];
    if(mirrors.length+applicationIds.length+positions.length*2>350)return {state:'hold',reason:'batch-too-large'};
    const after=[];let changed=false;
    for(const {p,decision:d} of rows){
      const noticeRef=db.collection('staffRetentionNotices').doc(idFor(ref.id,p));
      if(d.state==='delete') {changed=true;tx.delete(noticeRef);audit(tx,db,ref.path+'/'+(p.code||''),d.reason,new Date(now));continue;}
      if(d.state==='exempt'||(d.state==='hold'&&!d.expiresAt)){after.push(p);tx.delete(noticeRef);continue;}
      const next={...p,retentionStartedAt:new Date(d.anchor),retentionExpiresAt:new Date(d.expiresAt)};
      if(now>=d.expiresAt)next.retentionSuspended=true;
      if(!millis(p.retentionStartedAt)||!millis(p.retentionExpiresAt)||p.retentionSuspended!==next.retentionSuspended)changed=true;
      after.push(next);
      if(d.state==='keep'){tx.delete(noticeRef);continue;}
      tx.set(noticeRef,{email:ref.id,positionCode:p.code||'',academicYear:positionYear(p),expiresAt:new Date(d.expiresAt),deleteAt:new Date(d.deleteAt),stage:d.finalWarning?'final':d.state,updatedAt:new Date(now)} ,{merge:true});
    }
    if(changed){
      const data={...profile,...derive(after),updatedAt:new Date(now),retentionNoActivePositions:after.every(p=>p.retentionSuspended||p.active===false||p.revoked||p.revokedAt)};
      if(!after.length&&!profile.systemPosition)tx.delete(ref);else tx.set(ref,data);
    }
    for(const id of applicationIds)tx.delete(db.collection('staffApplications').doc(id));
    for(const mirror of mirrors)tx.delete(mirror);
    return {state:'processed',removed:removed.length,rows:rows.map(r=>r.decision)};
  });
}
// Older synchronizations kept tombstones after manual removal; expire those copies too.
export async function processAccountOrphans(db,ref,{now=Date.now(),preview=false}={}) {
  return db.runTransaction(async tx=>{
    const cfg=(await tx.get(configRef(db))).data();
    if(!cfg||(!preview&&cfg.mode!=='enabled'))return {state:'disabled'};
    const account=(await tx.get(ref)).data();if(!account?.email)return {state:'hold',reason:'missing-account-email'};
    const profile=(await tx.get(db.collection('staffProfiles').doc(account.email))).data();
    if(held(profile||{}))return {state:'hold',reason:'review-hold'};
    const positions=await tx.get(ref.collection('positions').limit(351)),applications=await tx.get(ref.collection('applications').limit(351));
    if(positions.size+applications.size>200)return {state:'hold',reason:'batch-too-large'};
    const sourceIds=new Set([...positions.docs.map(d=>d.data().sourceApplicationId),...applications.docs.map(d=>d.id)].filter(Boolean)),sources=new Map();
    for(const id of sourceIds)sources.set(id,(await tx.get(db.collection('staffApplications').doc(id))).data());
    const current=positionsOf(profile),plans=[];
    for(const doc of positions.docs){
      const p=doc.data();
      if(held(p)||sources.get(p.sourceApplicationId)||current.some(c=>c.code===p.code||(p.sourceApplicationId&&c.sourceApplicationId===p.sourceApplicationId)))continue;
      const application=applications.docs.find(a=>a.id===p.sourceApplicationId)?.data();
      const decision=staffDeadline(p,application,{},cfg,now);
      if(decision.state==='delete')plans.push(doc.ref);
    }
    for(const doc of applications.docs){
      if(sources.get(doc.id)||current.some(p=>p.sourceApplicationId===doc.id))continue;
      if(positions.docs.some(p=>p.data().sourceApplicationId===doc.id&&!plans.some(ref=>ref.path===p.ref.path)))continue;
      if(recordDeadline('staffApplications',doc.data(),cfg,now,doc.id).state==='delete')plans.push(doc.ref);
    }
    if(!preview)for(const child of plans){tx.delete(child);audit(tx,db,child.path,'orphan-staff-history',new Date(now));}
    return {state:preview?'preview':'processed',removed:preview?0:plans.length,rows:preview?plans.map(()=>({state:'delete'})):undefined};
  });
}
const childNames={budgetMeetingPolls:['voters','participation','ballots'],site_daily_unique_visitors:['browsers']};
async function relatedHold(tx,db,collection,id,d) {
  if(collection==='borrowProjects'){
    const requests=await tx.get(db.collection(await retentionPath(db,tx,'borrowAssetRequests')).where('borrowProjectId','==',id).limit(1));
    // Retain the catalog until all dependent history has independently expired.
    if(!requests.empty)return 'dependent-history';
  }
  if(collection==='budgetMeetings'){
    const polls=await tx.get(db.collection(await retentionPath(db,tx,'budgetMeetingPolls')).where('meetingId','==',id).limit(1));
    if(!polls.empty)return 'dependent-history';
  }
  if(collection==='budgetMeetingPolls' && d.meetingId){
    const meeting=(await tx.get(db.collection(await retentionPath(db,tx,'budgetMeetings')).doc(d.meetingId))).data();
    if(meeting && (held(meeting)||meeting.status!=='closed'))return 'meeting-not-closed';
  }
  if(collection==='staffApplications' && d.applicantEmail){
    const profile=(await tx.get(db.collection('staffProfiles').doc(d.applicantEmail))).data();
    if(profile && (held(profile)||positionsOf(profile).some(p=>p.sourceApplicationId===id)))return 'linked-position';
  }
  if(AUDIT_COLLECTIONS.includes(collection)){
    const paths=[];
    if(typeof d.path==='string'&&/^(staffProfiles|staffApplications)\/[^/]+$/.test(peopleLogicalPath(d.path)))paths.push(peopleLogicalPath(d.path));
    if(typeof d.path==='string'&&/^(staffProfiles|staffApplications|borrowAssetRequests|meetingRoomBookings|budgetApprovalRequests)\/[^/]+$/.test(d.path))paths.push(d.path);
    if(typeof d.path==='string'&&Object.values(SERVICE_PATHS).some(p=>d.path.startsWith(p+'/')&&d.path.split('/').length===4))paths.push(d.path);
    const types={borrowAssetRequest:'borrowAssetRequests',meetingRoomBooking:'meetingRoomBookings',budgetApprovalRequest:'budgetApprovalRequests'};
    if(types[d.entityType]&&typeof d.entityId==='string'&&!d.entityId.includes('/'))paths.push(types[d.entityType]+'/'+d.entityId);
    for(const path of paths){const type=recordType(path),active=await retentionPath(db,tx,type);const target=(await tx.get(db.doc(active+'/'+path.split('/').at(-1)))).data();if(target&&(held(target)||(['borrowAssetRequests','meetingRoomBookings','budgetApprovalRequests'].includes(type)&&recordDeadline(type,target,{},Date.now()).state==='hold')))return 'related-review';}
  }
  return null;
}
export async function processRecord(db,ref,{now=Date.now(),preview=false}={}) {
  // Unknown nested data is never silently orphaned. Known child collections are read in the transaction.
  return db.runTransaction(async tx=>{
    const cfg=(await tx.get(configRef(db))).data();
    if(!cfg||(!preview&&cfg.mode!=='enabled'))return {state:'disabled'};
    const collection=ref.parent.path===groupedRepresentatives?representativeType:serviceRecordType(peopleLogicalPath(systemLogicalPath(ref.parent.path)));
    if(migratedType(collection)){
      let activePath;
      try{activePath=await retentionPath(db,tx,collection);}catch(error){if(error.status===503)return {state:'hold',reason:collection===representativeType?'organization-migration-unavailable':'service-migration-unavailable'};throw error;}
      if(ref.parent.path!==activePath)return {state:'hold',reason:'inactive-layout'};
    }
    const snap=await tx.get(ref);if(!snap.exists)return {state:'missing'};
    const d=snap.data(),decision=recordDeadline(collection,d,cfg,now,ref.id);
    if(decision.state!=='delete')return decision;
    const hold=await relatedHold(tx,db,collection,ref.id,d);if(hold)return {state:'hold',reason:hold};
    const subcollections=await ref.listCollections();
    if(subcollections.some(c=>!(childNames[collection]||[]).includes(c.id)))return {state:'hold',reason:'unknown-subcollection'};
    const children=[];
    for(const name of childNames[collection]||[]){
      const docs=await tx.get(ref.collection(name).limit(351));
      if(docs.docs.some(doc=>held(doc.data())))return {state:'hold',reason:'child-review-hold'};
      children.push(...docs.docs.map(doc=>doc.ref));
    }
    if(collection==='staffApplications'&&d.applicantEmail)children.push(...await mirrorRefs(tx,db,d.applicantEmail,[ref.id],[ref.id,d.approvedPositionCode].filter(Boolean)));
    if(children.length>350)return {state:'hold',reason:'batch-too-large'};
    if(preview)return {...decision,children:children.length};
    for(const child of children)tx.delete(child);
    tx.delete(ref);
    if(collection!=='retentionAudit')audit(tx,db,ref.path,decision.reason,new Date(now));
    return {...decision,result:'deleted'};
  });
}
async function processNotice(db,ref,{preview=false}={}) {
  return db.runTransaction(async tx=>{
    const cfg=(await tx.get(configRef(db))).data();if(!cfg||(!preview&&cfg.mode!=='enabled'))return {state:'disabled'};
    const notice=(await tx.get(ref)).data();if(!notice)return {state:'missing'};
    const profile=(await tx.get(db.collection('staffProfiles').doc(notice.email))).data();
    if(positionsOf(profile).some(p=>p.code===notice.positionCode))return {state:'keep'};
    if(!preview)tx.delete(ref);
    return {state:preview?'delete':'processed'};
  });
}
// Summarize the same decisions as the sweep, without storing record identifiers.
export function summarizeDeadlines(summary,collection,result,now){
  if(collection!=='staffProfiles'&&!COLLECTIONS.includes(collection))return;
  for(const row of result.rows||[result]){
    if(row.state==='hold'&&['closure-required','closure-date-required','review-hold','child-review-hold','unknown-subcollection','batch-too-large'].includes(row.reason)){
      summary.review[collection]=(summary.review[collection]||0)+1;
    }else if(['keep','warning','suspended'].includes(row.state)&&row.deleteAt>now&&row.deleteAt<=now+30*DAY){
      const group=summary.upcoming[collection]??={count:0,first:row.deleteAt};
      group.count++;
      group.first=Math.min(group.first,row.deleteAt);
    }
  }
}

export async function sweepRetention({db,now=Date.now(),limit=100,clock=Date.now}) {
  const cfg=(await configRef(db).get()).data();
  if(!cfg||millis(cfg.legacyStartedAt)===null)return {mode:'unconfigured'};
  if(cfg.mode==='paused')return {mode:'paused'};
  const preview=cfg.mode!=='enabled',stopAt=clock()+420000;
  const stages=['staffProfiles','staffAccounts','staffRetentionNotices',...COLLECTIONS,'visitorBrowsers'];
  const progress=db.collection('retentionCursors').doc('sweep');
  const previous=(await progress.get()).data();
  const policyKey=hash(JSON.stringify([cfg.mode,cfg.version,millis(cfg.updatedAt),millis(cfg.legacyStartedAt),stages]));
  const resume=previous?.policyKey===policyKey && previous.pending.length>0;
  const cycle=resume?previous.cycle:randomUUID();
  const pending=new Set(resume?previous.pending:stages);
  const counts=resume?previous.counts:{scanned:0,deleted:0,candidates:0,failed:0,held:0};
  const deadlines=resume?previous.deadlines:{upcoming:{},review:{}};
  const priorFailures=counts.failed;
  // Commit the page position and cycle totals together, including empty final pages.
  async function checkpoint(collection,ref,position,more){
    if(!more)pending.delete(collection);
    const batch=db.batch();
    batch.set(ref,{...position,cycle,updatedAt:new Date(now)});
    batch.set(progress,{cycle,policyKey,pending:[...pending],counts,deadlines});
    await batch.commit();
  }
  for(const collection of pending){
    if(clock()>=stopAt)break;
    if(collection==='visitorBrowsers'){
      while(pending.has(collection)&&clock()<stopAt){
        let page;
        try{
          page=await visitorPage(db,{now,preview,limit,cycle,expired:()=>clock()>=stopAt});
        }catch(error){counts.failed++;break;}
        for(const key of Object.keys(counts))counts[key]+=page.counts[key]||0;
        await checkpoint(collection,page.cursorRef,{lastPath:page.lastPath},page.hasMore);
      }
      continue;
    }
    let collectionPath=collection;
    if(migratedType(collection)){
      try{collectionPath=await db.runTransaction(tx=>retentionPath(db,tx,collection));}
      catch(error){if(error.status===503)continue;throw error;}
    }
    const cursorRef=db.collection('retentionCursors').doc(migratedType(collection)?collection+'--'+hash(collectionPath).slice(0,16):collection);
    let more=true;
    while(more && clock()<stopAt){
      const cursor=(await cursorRef.get()).data();
      let query=db.collection(collectionPath).orderBy('__name__').limit(limit);
      if(cursor?.cycle===cycle&&cursor.lastId)query=query.startAfter(cursor.lastId);
      const page=await query.get();
      let deferred=false,lastId=null;
      for(const doc of page.docs){
        if(lastId && clock()>=stopAt)break;
        try{
          const result=await (collection==='staffProfiles'?processStaff:collection==='staffAccounts'?processAccountOrphans:collection==='staffRetentionNotices'?processNotice:processRecord)(db,doc.ref,{now,preview});
          if(['inactive-layout','organization-migration-unavailable','service-migration-unavailable'].includes(result.reason)){deferred=true;break;}
          summarizeDeadlines(deadlines,collection,result,now);
          counts.scanned++;if(result.state==='delete')counts.candidates++;if(result.rows)counts.candidates+=result.rows.filter(r=>r.state==='delete').length;
          if(result.result==='deleted')counts.deleted++;if(result.removed)counts.deleted+=result.removed;if(result.state==='hold')counts.held++;
        }catch(error){
          if(error.status===503){deferred=true;break;}
          counts.failed++;
          await db.collection('retentionAudit').add({collection,recordId:hash(doc.ref.path),reason:'processing-failed',result:'failed',at:new Date(now),errorCode:String(error.code||'unknown').slice(0,80),policyVersion:POLICY_VERSION});
        }
        lastId=doc.id;
      }
      if(deferred){
        if(lastId)await checkpoint(collection,cursorRef,{lastId},true);
        break;
      }
      more=page.size===limit || (page.size>0 && lastId!==page.docs.at(-1).id);
      await checkpoint(collection,cursorRef,{lastId:more?lastId:null},more);
    }
  }
  const incomplete=pending.size>0;
  const batch=db.batch();
  batch.set(progress,{cycle,policyKey,pending:[...pending],counts,deadlines});
  batch.set(db.collection('retentionRuns').doc('latest'),{...counts,deadlines,incomplete,mode:cfg.mode,at:new Date(now)});
  await batch.commit();
  return {...counts,incomplete,newFailures:counts.failed-priorFailures};
}

// Keep traffic totals. Only browser identifiers and the parent's last-browser identifier expire.
export async function sweepVisitorDetails(db,{now=Date.now(),preview=false,limit=100}={}) {
  const page=await visitorPage(db,{now,preview,limit});
  await page.cursorRef.set({lastPath:page.lastPath,updatedAt:new Date(now)});
  return {...page.counts,hasMore:page.hasMore};
}

async function visitorPage(db,{now,preview,limit,cycle,expired=()=>false}){
  const cursorRef=db.collection('retentionCursors').doc('visitorBrowsers-'+(systemSelection(db)?.analytics||'legacy')),cursor=(await cursorRef.get()).data();
  let query=db.collectionGroup('browsers').orderBy('__name__').limit(limit);
  if(cursor?.cycle===cycle&&cursor?.lastPath)query=query.startAfter(cursor.lastPath);
  const page=await query.get(),counts={scanned:0,deleted:0,candidates:0,held:0};
  let lastPath=null;
  for(const doc of page.docs){
    if(lastPath && expired())break;
    lastPath=doc.ref.path;
    if(!/^(site_daily_unique_visitors\/[^/]+|site_page_visitors\/[^/]+\/unique\/[^/]+)\/browsers\/[^/]+$/.test(systemLogicalPath(doc.ref.path)))continue;
    const visitorType=systemLogicalPath(doc.ref.path).split('/')[0];
    if(!doc.ref.path.startsWith(db.collection(visitorType).path+'/'))continue;
    const result=await db.runTransaction(async tx=>{
      const cfg=(await tx.get(configRef(db))).data();if(!cfg||(!preview&&cfg.mode!=='enabled'))return 'disabled';
      const parent=doc.ref.parent.parent,parentSnap=await tx.get(parent),child=await tx.get(doc.ref);
      if(!child.exists)return 'missing';
      const d=parentSnap.data()||{};if(held(d)||held(child.data()))return 'hold';
      const decision=recordDeadline('site_daily_unique_visitors',child.data(),cfg,now,parent.id);
      if(decision.state!=='delete')return decision.state;
      if(preview)return 'candidate';
      tx.delete(doc.ref);
      if(parentSnap.exists&&Object.hasOwn(d,'lastBrowserId')){const {lastBrowserId,...summary}=d;tx.set(parent,summary);}
      audit(tx,db,doc.ref.path,'visitor-details-15-months',new Date(now));return 'deleted';
    });
    counts.scanned++;if(result==='candidate'||result==='deleted')counts.candidates++;if(result==='deleted')counts.deleted++;if(result==='hold')counts.held++;
  }
  const hasMore=page.size===limit || (page.size>0 && lastPath!==page.docs.at(-1).ref.path);
  return {counts,cursorRef,lastPath:hasMore?lastPath:null,hasMore};
}

export async function manageRetention(header,input,runtime) {
  const {db}=runtime,actor=await actorFrom(header,runtime),now=runtime.now?.()??Date.now();
  const action=input?.action;
  if(!['status','notices','requestRenewal','renew','mode','hold','history','preview','closeBudget'].includes(action))fail(400,'คำขอไม่ถูกต้อง');
  return db.runTransaction(async tx=>{
    const permission=await permissions(tx,db,actor);
    const cfg=(await tx.get(configRef(db))).data();
    if(action==='status'){
      if(!permission.admin)fail(403,'เฉพาะแอดมินระบบ');
      return {config:cfg||null,lastRun:(await tx.get(db.collection('retentionRuns').doc('latest'))).data()||null};
    }
    if(action==='notices'){
      const years=positionsOf(permission.profile).filter(p=>canRenew(permission.profile,positionYear(p),now)).map(positionYear);
      const scope=input.scope||'all';
      if(!['all','own','review'].includes(scope))fail(400,'มุมมองรายการไม่ถูกต้อง');
      const queries=scope==='review'?[]:[db.collection('staffRetentionNotices').where('email','==',actor.email).limit(100)];
      if(scope!=='own'){
        if(permission.admin)queries.push(db.collection('staffRetentionNotices').limit(100));
        else for(const year of [...new Set(years)])queries.push(db.collection('staffRetentionNotices').where('academicYear','==',year).limit(100));
      }
      if(input.cursor && !/^[a-f0-9]{64}$/.test(input.cursor))fail(400,'หน้ารายการไม่ถูกต้อง');
      const found=new Map();
      for(let q of queries){q=q.orderBy('__name__');if(input.cursor)q=q.startAfter(input.cursor);for(const doc of (await tx.get(q)).docs)found.set(doc.id,{id:doc.id,...doc.data(),canApprove:permission.admin||canRenew(permission.profile,doc.data().academicYear,now)});}
      const items=[...found.values()].sort((a,b)=>a.id.localeCompare(b.id)).slice(0,100);
      return {items,cursor:items.length===100?items.at(-1).id:null};
    }
    if(action==='history'){
      if(!permission.admin)fail(403,'เฉพาะแอดมินระบบ');
      let q=db.collection('retentionAudit').orderBy('at','desc').orderBy('__name__','desc').limit(50);
      if(input.cursor){if(!Number.isFinite(input.cursor.at)||!/^[-\w]+$/.test(input.cursor.id||''))fail(400,'หน้าประวัติไม่ถูกต้อง');q=q.startAfter(new Date(input.cursor.at),input.cursor.id);}
      const docs=(await tx.get(q)).docs;return {items:docs.map(d=>({id:d.id,...d.data()})),cursor:docs.length===50?{at:millis(docs.at(-1).data().at),id:docs.at(-1).id}:null};
    }
    if(action==='mode'){
      if(!permission.admin)fail(403,'เฉพาะแอดมินระบบ');
      if(!cfg||millis(cfg.legacyStartedAt)===null)fail(409,'ยังไม่ได้บันทึกวันที่ขึ้น main');
      if(!['preview','enabled','paused'].includes(input.mode))fail(400,'โหมดไม่ถูกต้อง');
      tx.update(configRef(db),{mode:input.mode,updatedAt:new Date(now)});
      tx.create(db.collection('staffYearAudit').doc(),{action:'retention-mode',mode:input.mode,actorUid:actor.uid,at:new Date(now)});
      return {mode:input.mode};
    }
    if(action==='closeBudget'){
      if(!permission.admin)fail(403,'เฉพาะแอดมินระบบ');
      if(typeof input.id!=='string'||!input.id||input.id.includes('/'))fail(400,'รหัสคำขอไม่ถูกต้อง');
      const ref=db.collection(await retentionPath(db,tx,'budgetApprovalRequests')).doc(input.id),d=(await tx.get(ref)).data();
      if(!d)fail(404,'ไม่พบคำขอ');
      if(d.status!=='approved'||held(d))fail(409,'ต้องเป็นคำขอที่อนุมัติและไม่ได้พักเพื่อตรวจสอบ');
      if(d.closedAt)return {ok:true};
      tx.update(ref,{closedAt:new Date(now)});
      tx.create(db.collection('staffYearAudit').doc(),{action:'budget-closed-for-retention',path:ref.path,actorUid:actor.uid,at:new Date(now)});
      return {ok:true};
    }
    if(action==='hold'){
      if(!permission.admin)fail(403,'เฉพาะแอดมินระบบ');
      if(typeof input.hold!=='boolean'||typeof input.path!=='string'||!new RegExp(`^(${['staffProfiles',...COLLECTIONS,groupedRepresentatives,...Object.entries(SYSTEM_PATHS).filter(([key])=>COLLECTIONS.includes(key)).map(([,path])=>path),...Object.entries(PEOPLE_PATHS).filter(([key])=>key==='staffProfiles'||COLLECTIONS.includes(key)).map(([,path])=>path),...Object.entries(SERVICE_PATHS).filter(([key])=>COLLECTIONS.includes(key)).map(([,path])=>path)].join('|')})/[^/]+$`).test(input.path))fail(400,'รายการไม่ถูกต้อง');
      const type=recordType(input.path),activePath=await retentionPath(db,tx,type);
      if(input.path.split('/').length===4&&input.path.split('/').slice(0,-1).join('/')!==activePath)fail(409,'โครงสร้างข้อมูลเปลี่ยนแล้ว กรุณาโหลดใหม่');
      const ref=db.collection(activePath).doc(input.path.split('/').at(-1));if(!(await tx.get(ref)).exists)fail(404,'ไม่พบรายการ');
      tx.update(ref,{retentionHold:input.hold});tx.create(db.collection('staffYearAudit').doc(),{action:'retention-hold',path:ref.path,hold:input.hold,actorUid:actor.uid,at:new Date(now)});return {ok:true};
    }
    if(action==='preview'){
      if(!permission.admin)fail(403,'เฉพาะแอดมินระบบ');
      if(!['staffProfiles',...COLLECTIONS].includes(input.collection))fail(400,'ประเภทข้อมูลไม่ถูกต้อง');
      const collectionPath=await retentionPath(db,tx,input.collection);
      const cursorPrefix=migratedType(input.collection)?hash(collectionPath).slice(0,16)+':':'';
      let q=db.collection(collectionPath).orderBy('__name__').limit(50);
      if(input.cursor){if(typeof input.cursor!=='string'||input.cursor.includes('/')||(cursorPrefix&&!input.cursor.startsWith(cursorPrefix)))fail(400,'หน้าไม่ถูกต้อง กรุณาโหลดใหม่');q=q.startAfter(input.cursor.slice(cursorPrefix.length));}
      const docs=(await tx.get(q)).docs;
      const items=[];
      for(const doc of docs){
        if(input.collection==='staffProfiles'){
          for(const p of positionsOf(doc.data())){
            const application=p.sourceApplicationId?(await tx.get(db.collection('staffApplications').doc(p.sourceApplicationId))).data():null;
            items.push({id:doc.id,manualHold:doc.data().retentionHold===true,positionCode:p.code||'',...staffDeadline(p,application,doc.data(),cfg||{},now)});
          }
        }else items.push({id:doc.id,manualHold:doc.data().retentionHold===true,...recordDeadline(input.collection,doc.data(),cfg||{},now,doc.id)});
      }
      return {items,cursor:docs.length===50?cursorPrefix+docs.at(-1).id:null,note:'การประเมินเบื้องต้น งานลบจะตรวจข้อมูลที่เกี่ยวข้องซ้ำ'};
    }
    if(!cfg||millis(cfg.legacyStartedAt)===null)fail(409,'ยังไม่ได้ตั้งวันที่เริ่มนับ');
    if(typeof input.noticeId!=='string'||!/^[a-f0-9]{64}$/.test(input.noticeId))fail(400,'รายการไม่ถูกต้อง');
    const noticeRef=db.collection('staffRetentionNotices').doc(input.noticeId),notice=(await tx.get(noticeRef)).data();
    if(!notice)fail(404,'ไม่พบรายการต่ออายุ');
    const ref=db.collection('staffProfiles').doc(notice.email),profile=(await tx.get(ref)).data();
    if(!profile)fail(404,'ไม่พบข้อมูลสตาฟ');
    const positions=positionsOf(profile),p=positions.find(p=>p.code===notice.positionCode);
    if(!p||isTreasurer(p))fail(409,'ตำแหน่งเปลี่ยนแล้ว');
    const app=p.sourceApplicationId?(await tx.get(db.collection('staffApplications').doc(p.sourceApplicationId))).data():null;
    const deadline=staffDeadline(p,app,profile,cfg,now);
    if(now<deadline.expiresAt-30*DAY)fail(409,'ยังไม่ถึงช่วงต่ออายุ');
    if(action==='requestRenewal'){
      if(notice.email!==actor.email)fail(403,'ขอต่ออายุได้เฉพาะตัวเอง');
      tx.update(noticeRef,{requestedAt:new Date(now)});return {ok:true};
    }
    if(!permission.admin&&!canRenew(permission.profile,positionYear(p),now))fail(403,'เฉพาะเหรัญญิกประจำปีของตำแหน่งนี้ หรือแอดมินระบบ');
    if(millis(input.expectedExpiresAt)!==deadline.expiresAt)fail(409,'รายการเปลี่ยนแล้ว กรุณาโหลดใหม่');
    const expiresAt=addMonths(deadline.expiresAt,12);
    if(expiresAt<=now)fail(409,'ข้อมูลหมดอายุมานาน ต้องตรวจสอบตำแหน่งก่อน');
    const next={...p,retentionStartedAt:new Date(deadline.anchor),retentionExpiresAt:new Date(expiresAt)};delete next.retentionSuspended;
    const after=positions.map(value=>value===p?next:value);
    tx.set(ref,{...profile,...derive(after),retentionNoActivePositions:after.every(p=>p.retentionSuspended||p.active===false||p.revoked||p.revokedAt),updatedAt:new Date(now)});
    tx.delete(noticeRef);tx.create(db.collection('staffYearAudit').doc(),{action:'staff-renewed',path:ref.path,positionCode:p.code,year:positionYear(p),actorUid:actor.uid,previousExpiresAt:new Date(deadline.expiresAt),expiresAt:new Date(expiresAt),at:new Date(now)});
    return {ok:true,expiresAt:new Date(expiresAt)};
  });
}
