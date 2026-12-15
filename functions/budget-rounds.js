import {appendAuditEvent} from './audit-events.js';
import {serviceCollections} from './service-layout.js';
export const MAX_ATOMIC_ROUND_REQUESTS = 450;
import {readSystemAdminAccess} from './system-admin-access.js';
import {deriveBudgetAcademicYears} from './borrow-year-access.js';
const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
const text=v=>String(v??'').trim();
const version=v=>v?JSON.stringify([v.seconds??v._seconds??v,v.nanoseconds??v._nanoseconds??0]):'null';
export function normalizeBudgetRound(r={}){
 const groups=r.budgetGroupCeilings||{};
 return {id:text(r.id),year:text(r.year||r.budgetRoundYear),roundNo:text(r.roundNo||r.budgetRoundNo).replace(/\s+/g,' '),deadline:text(r.deadline||r.budgetRequestDeadline),deadlineTime:text(r.deadlineTime||r.budgetRequestDeadlineTime)||'23:59',budgetCeiling:Number(r.budgetCeiling||0),budgetGroupCeilings:Object.fromEntries(Object.entries(groups).sort(([a],[b])=>a.localeCompare(b)).filter(([,n])=>Number(n)>0).map(([k,n])=>[k,Number(n)]))};
}
const roundsOf=s=>Array.isArray(s.budgetActiveRounds)&&s.budgetActiveRounds.length?s.budgetActiveRounds:s.currentBudgetRoundId?[{id:s.currentBudgetRoundId,year:s.budgetRoundYear,roundNo:s.budgetRoundNo,deadline:s.budgetRequestDeadline,deadlineTime:s.budgetRequestDeadlineTime,budgetCeiling:s.budgetCeiling,budgetGroupCeilings:s.budgetGroupCeilings}]:[];
function validateRound(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail(400,'ข้อมูลรอบไม่ถูกต้อง');
 const r=normalizeBudgetRound(raw);
 if(!r.id||r.id.length>200||!/^25\d{2}$/.test(r.year)||!r.roundNo||r.roundNo.length>100)fail(400,'กรุณาระบุปีและชื่อรอบให้ถูกต้อง');
 const date=new Date(r.deadline+'T00:00:00Z');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(r.deadline)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==r.deadline||!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.deadlineTime))fail(400,'วันเวลาปิดรับไม่ถูกต้อง');
 if(typeof raw.budgetCeiling!=='number'||!Number.isFinite(r.budgetCeiling)||r.budgetCeiling<0)fail(400,'เพดานงบต้องเป็นตัวเลขที่ไม่ติดลบ');
 const groups=raw.budgetGroupCeilings||{};
 if(typeof groups!=='object'||Array.isArray(groups)||Object.keys(groups).length>100||Object.entries(groups).some(([k,v])=>!k.trim()||k.length>160||typeof v!=='number'||!Number.isFinite(v)||v<0))fail(400,'เพดานย่อยไม่ถูกต้อง');
 if(Object.values(groups).reduce((a,b)=>a+b,0)>r.budgetCeiling)fail(400,'ผลรวมเพดานย่อยเกินเพดานรวม');
 return {...r,label:`ปี ${r.year} รอบ ${r.roundNo}`};
}
export async function mutateBudgetRound(header,input,{auth,db,timestamp,now=()=>Date.now()}){
 if(!/^Bearer [^\s]+$/.test(header||''))fail(401,'กรุณาเข้าสู่ระบบ');
 let user,token;try{token=await auth.verifyIdToken(header.slice(7),true);user=await auth.getUser(token.uid)}catch{fail(401,'กรุณาเข้าสู่ระบบใหม่')}
 if(!user||user.uid!==token.uid||user.disabled||!user.emailVerified||token.email_verified!==true||user.email?.toLowerCase()!==token.email?.toLowerCase())fail(403,'บัญชีไม่พร้อมใช้งาน');
 if(!input||!['save','delete'].includes(input.action)||typeof input.id!=='string'||!input.id||input.id.length>200||!Object.hasOwn(input,'expectedRound'))fail(400,'คำขอไม่ถูกต้อง');
 const next=input.action==='save'?validateRound(input.round):null;
 if(next&&next.id!==input.id)fail(400,'รหัสรอบไม่ตรงกัน');
 return db.runTransaction(async tx=>{
  const servicePaths=await serviceCollections(db,tx,'budget');
  const ref=db.collection(servicePaths.budgetApprovalSettings).doc('global');
  const access=await readSystemAdminAccess(db,user.uid,user.email.toLowerCase(),tx);
  const email=user.email.toLowerCase();
  if(!access.active&&!/@([^@]+[.])?chula[.]ac[.]th$/.test(email)&&email!=='tuwanon.kimchiang@gmail.com'){
   const accessSnap=await tx.get(db.collection('authEmailAccess').doc(email)),temporary=accessSnap.exists?accessSnap.data():{};
   if(temporary.active!==true||(temporary.status&&temporary.status!=='approved')||temporary.email!==email||!temporary.startsAt?.toMillis||!temporary.endsAt?.toMillis||temporary.startsAt.toMillis()>now()||temporary.endsAt.toMillis()<=now())fail(403,'สิทธิ์เข้าระบบหมดอายุหรือถูกถอน');
  }
  const profileSnap=await tx.get(db.collection('staffProfiles').doc(user.email.toLowerCase())),p=profileSnap.exists?profileSnap.data():{};
  const years=p.active===false||p.disabled===true?[]:deriveBudgetAcademicYears(p.positions?.length?p.positions:[{...(p.active===false?{active:false}:{}),...(p.revoked===true?{revoked:true}:{}),...(p.revokedAt?{revokedAt:p.revokedAt}:{}),code:p.positionCode,name:p.position,academicYear:p.academicYear,allowedPages:p.allowedPages}]);
  const can=year=>access.active||years.includes(year);
  const snap=await tx.get(ref),settings=snap.exists?snap.data():{},rounds=roundsOf(settings),old=rounds.find(r=>r.id===input.id);
  if((old&&!can(normalizeBudgetRound(old).year))||(next&&!can(next.year))||(!old&&!next))fail(403,'ไม่มีสิทธิ์จัดการรอบของปีการศึกษานี้');
  if(JSON.stringify(old?normalizeBudgetRound(old):null)!==JSON.stringify(input.expectedRound?normalizeBudgetRound(input.expectedRound):null))fail(409,'ข้อมูลรอบเปลี่ยนแล้ว กรุณาเลือกแก้ไขรอบอีกครั้ง');
  if(next&&rounds.some(r=>r.id!==input.id&&normalizeBudgetRound(r).year===next.year&&normalizeBudgetRound(r).roundNo===next.roundNo))fail(409,'มีรอบชื่อนี้ในปีการศึกษานี้แล้ว');
  let requests=[];
  const renamed=old&&next&&(normalizeBudgetRound(old).year!==next.year||normalizeBudgetRound(old).roundNo!==next.roundNo);
  if(input.action==='delete'||renamed){
   const rows=await tx.get(db.collection(servicePaths.budgetApprovalRequests).where('budgetRoundId','==',input.id).limit(MAX_ATOMIC_ROUND_REQUESTS + 1));requests=rows.docs;
   if(requests.length>MAX_ATOMIC_ROUND_REQUESTS)fail(409,`รอบนี้มีคำขอเกิน ${MAX_ATOMIC_ROUND_REQUESTS} รายการ ต้องดำเนินการเป็นงานแยก ข้อมูลยังไม่ถูกแก้ไข`);
   if(renamed&&normalizeBudgetRound(old).year!==next.year&&requests.length)fail(400,'รอบที่มีคำขอแล้วเปลี่ยนปีไม่ได้ กรุณาสร้างรอบใหม่');
   if(requests.some(doc=>text(doc.data().budgetRoundYear||doc.data().academicYear)!==normalizeBudgetRound(old).year))fail(409,'พบคำขอที่ปีไม่ตรงกับรอบ กรุณาให้แอดมินตรวจข้อมูล');
   if(input.action==='delete'){
    const expected=input.expectedRequests;
    if(!Array.isArray(expected)||expected.length!==requests.length||new Set(expected.map(r=>r.id)).size!==expected.length||requests.some(doc=>{const e=expected.find(r=>r.id===doc.id);return !e||version(e.updatedAt)!==version(doc.data().updatedAt)}))fail(409,'รายการคำขอเปลี่ยนหลังเปิดหน้าต่างยืนยัน กรุณาตรวจและยืนยันใหม่');
   }
  }
  const updated=rounds.filter(r=>r.id!==input.id);if(next)updated.push(next);
  const currentId=text(settings.currentBudgetRoundId),current=updated.find(r=>r.id===currentId)||updated.slice().sort((a,b)=>text(b.year).localeCompare(text(a.year)))[0];
  const patch={budgetActiveRounds:updated,updatedAt:timestamp()};
  // Keep the legacy current-round fields coherent without replacing other years or unrelated settings.
  if(currentId===input.id||!rounds.some(r=>r.id===currentId)){
   const c=current?normalizeBudgetRound(current):{};
   Object.assign(patch,{currentBudgetRoundId:c.id||'',budgetRoundYear:c.year||'',budgetRoundNo:c.roundNo||'',budgetRequestDeadline:c.deadline||'',budgetRequestDeadlineTime:c.deadlineTime||'',budgetCeiling:c.budgetCeiling||0,budgetGroupCeilings:c.budgetGroupCeilings||{}});
  }
  for(const doc of requests)if(input.action==='delete')tx.delete(doc.ref);else tx.update(doc.ref,{budgetRoundNo:next.roundNo,updatedAt:timestamp()});
  if(snap.exists)tx.update(ref,patch);else tx.set(ref,patch);
  appendAuditEvent(tx, db, { action: input.action==='delete'?'budget.round.delete':'budget.settings.update', entityType: 'budgetApprovalSettings', entityId: input.id,
    before: old ? normalizeBudgetRound(old) : null, after: next, actor: {...user,role:'staff'} }, timestamp);
  tx.set(db.collection('budgetRoundAudit').doc(),{action:input.action,roundId:input.id,academicYear:next?.year||normalizeBudgetRound(old).year,actorUid:user.uid,actorEmail:user.email.toLowerCase(),requestCount:requests.length,requestIds:requests.map(doc=>doc.id),createdAt:timestamp()});
  return {round:next,deletedRequestCount:input.action==='delete'?requests.length:0,syncedRequestCount:renamed?requests.length:0};
 });
}
