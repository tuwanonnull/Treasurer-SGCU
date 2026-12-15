import {appendAuditEvent} from './audit-events.js';
import {serviceCollections} from './service-layout.js';
import {readSystemAdminAccess} from './system-admin-access.js';
import {organizationCollections} from './organization-layout.js';
const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
const text=value=>String(value??'').trim();
export function budgetRequestYear(data={}){
 const year=text(data.budgetRoundYear||data.academicYear);
 return /^25\d{2}$/.test(year)&&(!data.academicYear||text(data.academicYear)===year)?year:'';
}
const sameOrg=(a,b)=>{
 const id=text(a.organizationId||a.organizationCatalogId),other=text(b.organizationId||b.organizationCatalogId);
 if(id&&other)return id===other;
 return !!text(a.organizationType)&&!!text(a.organizationName)&&text(a.organizationType)===text(b.organizationType)&&text(a.organizationName)===text(b.organizationName);
};
const version=v=>v?JSON.stringify([v.seconds??v._seconds??v,v.nanoseconds??v._nanoseconds??0]):'null';
const editable=['projectName','description','activityLocation','prepStartDate','operationEndDate','studentOperators','studentParticipants','estimatedExpense'];
export async function mutateBudgetRequest(header,input,{auth,db,timestamp,now=()=>Date.now()}){
 if(!/^Bearer [^\s]+$/.test(header||''))fail(401,'กรุณาเข้าสู่ระบบ');
 let user,token;try{token=await auth.verifyIdToken(header.slice(7),true);user=await auth.getUser(token.uid)}catch{fail(401,'กรุณาเข้าสู่ระบบใหม่')}
 if(user.uid!==token.uid||user.disabled||!user.emailVerified||!token.email_verified||user.email?.toLowerCase()!==token.email?.toLowerCase())fail(403,'บัญชีไม่พร้อมใช้งาน');
 const {action,id,data={},expectedUpdatedAt}=input||{};
 if(!['create','update','delete'].includes(action)|| (action!=='create'&&(!/^[^/]{1,254}$/.test(id||'')||!Object.hasOwn(input,'expectedUpdatedAt'))))fail(400,'คำขอไม่ถูกต้อง');
 if(!data||typeof data!=='object'||Array.isArray(data))fail(400,'ข้อมูลไม่ถูกต้อง');
 const requestId=action==='create'?db.collection('budgetApprovalRequests').doc().id:id,email=user.email.toLowerCase();
 return db.runTransaction(async tx=>{
  const servicePaths=await serviceCollections(db,tx,'budget');
  const ref=db.collection(servicePaths.budgetApprovalRequests).doc(requestId);
  const organizationPaths=await organizationCollections(db,tx);
  if(!/@([^@]+[.])?chula[.]ac[.]th$/.test(email)&&email!=='tuwanon.kimchiang@gmail.com'){
   const admin=await readSystemAdminAccess(db,user.uid,email,tx);
   if(!admin.active){const accessSnap=await tx.get(db.collection('authEmailAccess').doc(email));const access=accessSnap.exists?accessSnap.data():{};
    if(access.active!==true||(access.status&&access.status!=='approved')||access.email!==email||!access.startsAt?.toMillis||!access.endsAt?.toMillis||access.startsAt.toMillis()>now()||access.endsAt.toMillis()<=now())fail(403,'สิทธิ์เข้าระบบหมดอายุหรือถูกถอน');}
  }
  const snap=await tx.get(ref),old=snap.exists?snap.data():null;
  if(action!=='create'&&!old)fail(404,'ไม่พบคำขอ');
  if(action==='create'&&old)fail(409,'รายการซ้ำ');
  const source=old||data,year=budgetRequestYear(source);
  if(!year)fail(400,'คำขอไม่มีปีการศึกษาที่ชัดเจน กรุณาให้แอดมินตรวจข้อมูล');
  if(old&&(old.status!=='pending'||version(old.updatedAt)!==version(expectedUpdatedAt)))fail(409,'รายการเปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่');
  const reps=await tx.get(db.collection(organizationPaths.representatives).where('applicantEmail','==',email));
  const approved=reps.docs.find(doc=>{const r=doc.data();return r.status==='approved'&&r.active!==false&&r.revoked!==true&&(!r.applicantUid||r.applicantUid===user.uid)&&text(r.academicYear)===year&&sameOrg(r,source)});
  if(!approved)fail(403,'ต้องเป็นตัวแทนที่อนุมัติแล้วขององค์กรและปีการศึกษานี้');
  const settingsSnap=await tx.get(db.collection(servicePaths.budgetApprovalSettings).doc('global')),settings=settingsSnap.exists?settingsSnap.data():{};
  const rounds=Array.isArray(settings.budgetActiveRounds)&&settings.budgetActiveRounds.length?settings.budgetActiveRounds:[{id:settings.currentBudgetRoundId,year:settings.budgetRoundYear,deadline:settings.budgetRequestDeadline,deadlineTime:settings.budgetRequestDeadlineTime}];
  const round=rounds.find(r=>text(r.id)===text(source.budgetRoundId)&&text(r.year||r.budgetRoundYear)===year);
  const deadline=round&&Date.parse(`${round.deadline||round.budgetRequestDeadline}T${round.deadlineTime||round.budgetRequestDeadlineTime||'23:59'}:59+07:00`);
  if(!round||!Number.isFinite(deadline)||now()>deadline)fail(403,'รอบรับคำขอนี้ปิดแล้วหรือไม่ตรงกับปีการศึกษา');
  let auditAfter = null;
  if(action==='delete'){tx.delete(ref);}
  else{
   if(old){
    for(const key of ['budgetRoundId','budgetRoundYear','organizationType','organizationName','organizationId'])if(Object.hasOwn(data,key)&&text(data[key])!==text(old[key]))fail(400,'ไม่สามารถย้ายปี รอบ หรือองค์กรของคำขอเดิม');
   }
   const patch={};for(const key of editable)if(Object.hasOwn(data,key)){
    const v=data[key];if(['studentOperators','studentParticipants','estimatedExpense'].includes(key)){if(typeof v!=='number'||!Number.isFinite(v)||v<0)fail(400,'จำนวนและงบประมาณต้องไม่ติดลบ');}
    else if(typeof v!=='string'||v.length>20000)fail(400,'ข้อความไม่ถูกต้อง');patch[key]=v;
   }
   const result=old?{...old,...patch}:{...patch,requestType:'budget_approval',status:'pending',budgetRoundYear:year,budgetRoundId:source.budgetRoundId,budgetRoundNo:text(round.roundNo||data.budgetRoundNo),requesterEmail:email,requester:{email,uid:user.uid,displayName:user.displayName||''},accountEmail:email,createdAt:timestamp()};
   if(!old){
    for(const key of ['displayName','profileType','nickname','studentId','faculty','year','phone','lineId']){
     const value=data.requester?.[key];if(typeof value==='string'&&value.length<=300)result.requester[key]=value;
    }
    const rep=approved.data();for(const key of ['organizationType','organizationName','organizationId','organizationCatalogId','baseOrganizationId','organizationCode','organizationDocumentRunCode'])result[key]=text(rep[key]);result.representative={status:'approved',applicationId:approved.id,role:rep.representativeRole||'',email};}
   result.updatedAt=timestamp();result.updatedByUid=user.uid;result.updatedByEmail=email;tx.set(ref,result);auditAfter=result;
  }
  appendAuditEvent(tx, db, { action: 'budget.request.'+action, entityType: 'budgetApprovalRequest', entityId: ref.id,
    before: old, after: auditAfter, actor: user }, timestamp);
  tx.set(db.collection('budgetRequestAudit').doc(),{action,requestId:ref.id,academicYear:year,actorUid:user.uid,actorEmail:email,representativeApplicationId:approved.id,createdAt:timestamp()});
  return {id:ref.id};
 });
}
