import {appendAuditEvent} from './audit-events.js';
import {peopleLogicalPath} from './people-layout.js';
import {deriveBorrowAcademicYears, deriveBudgetAcademicYears, deriveAnnualServiceYears} from './borrow-year-access.js';
import {livePosition,expiryCeiling} from './retention-policy.js';
import {isDeepStrictEqual} from 'node:util';
import {canManageAcademicYear,validAcademicYear} from './academic-years.js';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
export function positionYear(position={}){
 const match=/^SGCU(\d{2})\.10\.\d{2}\.\d{2}-\d{3,}$/.exec(position.code||position.positionCode||'');
 const coded=match?'25'+match[1]:'';
 const explicit=position.academicYear;
 if(explicit&&(!validAcademicYear(explicit)||(coded&&explicit!==coded)))fail(400,'ปีตำแหน่งไม่ตรงกับรหัสตำแหน่ง');
 return explicit||coded;
}
export const positionsOf=profile=>Array.isArray(profile?.positions)&&profile.positions.length?profile.positions:profile?.positionCode?[{...(profile.active===false?{active:false}:{}),...(profile.revoked===true?{revoked:true}:{}),...(profile.revokedAt?{revokedAt:profile.revokedAt}:{}),name:profile.position||'',code:profile.positionCode,yy:profile.positionCodeYY||profile.divisionCodeYY||'',zz:profile.positionCodeZZ||'',allowedPages:profile.allowedPages||[],sourceApplicationId:profile.sourceApplicationId||'',...(profile.academicYear?{academicYear:profile.academicYear}:{})}]:[];
const key=p=>String(p.sourceApplicationId||p.code||'');
const authority=p=>({name:p.name||'',code:p.code||'',academicYear:positionYear(p),allowedPages:[...(p.allowedPages||[])].sort(),active:p.active!==false,revoked:p.revoked===true||!!p.revokedAt,sourceApplicationId:p.sourceApplicationId||''});
const comparable=value=>{
 if(value&&typeof value==='object'&&typeof value.seconds==='number')return {__seconds:value.seconds,__nanoseconds:value.nanoseconds||0};
 if(Array.isArray(value))return value.map(comparable);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,comparable(v)]));
 return value;
};
function normalizePosition(p){
 if(!p||typeof p!=='object'||Array.isArray(p))fail(400,'ตำแหน่งไม่ถูกต้อง');
 const name=String(p.name||'').trim(),code=String(p.code||'').trim();
 const m=/^SGCU(\d{2})\.10\.(\d{2})\.(\d{2})-\d{3,}$/.exec(code);
 if(!name||name.length>160||!m||!Array.isArray(p.allowedPages)||p.allowedPages.length>80||p.allowedPages.some(v=>typeof v!=='string'||v.length>100))fail(400,'ชื่อ รหัส หรือสิทธิ์ตำแหน่งไม่ถูกต้อง');
 const year=positionYear(p);if(!year)fail(400,'กรุณาระบุปีตำแหน่ง');
 return {name,code,academicYear:year,yy:m[2],zz:m[3],allowedPages:[...new Set(p.allowedPages)],sourceApplicationId:String(p.sourceApplicationId||''),approvedAt:p.approvedAt||null,...(p.active===false?{active:false}:{}),...(p.revoked===true?{revoked:true}:{}),...(p.revokedAt?{revokedAt:p.revokedAt}:{})};
}
export const derive=rawPositions=>{
 const positions=rawPositions.map(p=>{const m=/^SGCU(\d{2})\.10\.(\d{2})\.(\d{2})-\d{3,}$/.exec(p.code||'');return m?{...p,yy:m[2],zz:m[3]}:p});
 const live=positions.filter(p=>livePosition(p));
 const heads=live.filter(p=>p.yy==='00'||['หัวหน้าสตาฟ','เหรัญญิก'].includes(p.name));
 const yearExpiry={};
 for(const [field,deriveYears] of Object.entries({borrowAcademicYears:deriveBorrowAcademicYears,budgetAcademicYears:deriveBudgetAcademicYears,headAcademicYears:deriveAnnualServiceYears})){
  yearExpiry[field]=Object.fromEntries(deriveYears(live).map(year=>[year,expiryCeiling(live.filter(p=>deriveYears([p]).includes(year)))]));
 }
 const primary=live[0],match=/^SGCU(\d{2})\.10\.(\d{2})\.(\d{2})-(\d{3,})$/.exec(primary?.code||'');
 return {positions,retentionAccessExpiresAt:expiryCeiling(live),retentionHeadExpiresAt:expiryCeiling(heads),retentionYearExpiry:yearExpiry,borrowAcademicYears:deriveBorrowAcademicYears(positions),budgetAcademicYears:deriveBudgetAcademicYears(positions),headAcademicYears:deriveAnnualServiceYears(positions),retentionNoActivePositions:live.length===0,role:live.length?(live.some(p=>p.yy==='00')?'0':'1'):'',position:primary?.name||'',positionCode:primary?.code||'',positionCodeXX:match?.[1]||'',positionCodeYY:primary?.yy||'',positionCodeZZ:primary?.zz||'',positionCodeAAA:match?.[4]||'',divisionCodeYY:primary?.yy||'',divisionCodesYY:[...new Set(live.map(p=>p.yy).filter(Boolean))],allowedPages:[...new Set(live.flatMap(p=>p.allowedPages||[]))],sourceApplicationId:primary?.sourceApplicationId||''};
};
const profileFields=new Set(['email','name','nick','positions','role','position','positionCode','positionCodeXX','positionCodeYY','positionCodeZZ','positionCodeAAA','divisionCodeYY','divisionCodesYY','allowedPages','sourceApplicationId','approvedByUid','approvedByEmail','approvedAt','revokedAt','updatedAt','deletedApplicationId','active','disabled']);
const applicationFields=new Set(['status','reviewedAt','reviewedByUid','reviewedByEmail','reviewedNote','approvedPosition','approvedPositionCode','academicYear','updatedAt']);
export async function mutateStaffYears(header,input,{auth,db,timestamp}){
 if(!/^Bearer [^\s]+$/.test(header||''))fail(401,'กรุณาเข้าสู่ระบบ');
 let user,token;try{token=await auth.verifyIdToken(header.slice(7),true);user=await auth.getUser(token.uid)}catch{fail(401,'กรุณาเข้าสู่ระบบใหม่')}
 if(!user||user.disabled||!user.emailVerified||token.email_verified!==true||user.email?.toLowerCase()!==token.email?.toLowerCase()||user.uid!==token.uid)fail(403,'บัญชีไม่พร้อมใช้งาน');
 if(!input||Object.keys(input).some(k=>k!=='operations')||!Array.isArray(input.operations)||!input.operations.length||input.operations.length>100)fail(400,'รองรับครั้งละ 1–100 รายการ');
 const ops=input.operations.map(op=>op&&typeof op==='object'?{...op,path:peopleLogicalPath(op.path)}:op),seen=new Set();
 for(const op of ops){
  if(!op||Object.keys(op).some(k=>!['path','type','data','expected'].includes(k))||!/^((staffProfiles)|(staffApplications))\/[^/]{1,254}$/.test(op.path||'')||!['set','update','delete'].includes(op.type)||!Object.hasOwn(op,'expected')||seen.has(op.path))fail(400,'รายการบันทึกไม่ถูกต้อง');
  seen.add(op.path);
  if(op.type!=='delete'&&(!op.data||typeof op.data!=='object'||Array.isArray(op.data)))fail(400,'ข้อมูลบันทึกไม่ถูกต้อง');
 }
 const email=user.email.toLowerCase();
 return db.runTransaction(async tx=>{
  const registry=await tx.get(db.collection('systemAccess').doc('administrators'));
  const actor=await tx.get(db.collection('staffProfiles').doc(email));
  const profile=actor.data();
  const admin=registry.data()?.members?.some(m=>m.uid===user.uid&&m.email===email)===true;
  // Always use the actor's pre-write assignments, including for self/batch edits.
  const allowedYear=year=>admin||(!!year&&canManageAcademicYear(profile,year));
  const snapshots=[];
  for(const op of ops){const [collection,id]=op.path.split('/');const ref=db.collection(collection).doc(id);snapshots.push({op,ref,snapshot:await tx.get(ref),collection,id});}
  const plans=[];
  for(const {op,ref,snapshot,collection,id} of snapshots){
   const old=snapshot.data()||null;
   if(!isDeepStrictEqual(comparable(old),comparable(op.expected)))fail(409,'ข้อมูลสมาชิกหรือคำขอเปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่ก่อนทำรายการ');
   if(collection==='staffProfiles'){
    const before=positionsOf(old);
    if(op.type==='delete'){
     if(!old)continue;
     if(old.systemPosition)fail(409,'บัญชีนี้มีตำแหน่งแอดมินระบบ ไม่สามารถลบโปรไฟล์ทั้งบัญชี');
     if(!admin&&(!before.length||before.some(p=>!allowedYear(positionYear(p)))))fail(403,'ไม่สามารถลบตำแหน่งของปีอื่นได้');
     plans.push({ref,remove:true,op,years:[...new Set(before.map(positionYear))]});continue;
    }
    if(Object.keys(op.data).some(k=>!profileFields.has(k)))fail(400,'ข้อมูลสิทธิ์ต้องผ่านบริการที่กำหนด');
    if(op.data.email&&op.data.email!==id)fail(400,'อีเมลต้องตรงกับบัญชี');
    if(!admin&&['active','disabled'].some(k=>Object.hasOwn(op.data,k)&&op.data[k]!==old?.[k]))fail(403,'เฉพาะแอดมินระบบที่เปิดหรือปิดทั้งบัญชีได้');
    if(old?.systemPosition&&['active','disabled'].some(k=>Object.hasOwn(op.data,k)&&op.data[k]!==old[k]))fail(409,'ไม่สามารถปิดบัญชีผู้ดำรงตำแหน่งแอดมินระบบ');
    const proposed=op.data.positions===undefined?before:op.data.positions;
    if(!Array.isArray(proposed)||proposed.length>30)fail(400,'ตำแหน่งต้องเป็นรายการไม่เกิน 30 ตำแหน่ง');
    const beforeMap=new Map(before.map(p=>[key(p),p]));const after=[];const keys=new Set();const changedYears=new Set();
    for(const candidate of proposed){
     if(!candidate||typeof candidate!=='object'||keys.has(key(candidate)))fail(400,'ตำแหน่งไม่ถูกต้องหรือซ้ำ');
     const existing=beforeMap.get(key(candidate));
     // Preserve unchanged records byte-for-byte, even old shapes/metadata.
     if(existing&&isDeepStrictEqual(authority(existing),authority(candidate))){after.push(existing);keys.add(key(existing));continue;}
     const next=normalizePosition(candidate),year=positionYear(next);
     for(const field of ['retentionStartedAt','retentionExpiresAt','retentionSuspended','retentionHold'])if(existing&&Object.hasOwn(existing,field))next[field]=existing[field];
     if(!allowedYear(year)||(existing&&!allowedYear(positionYear(existing))))fail(403,'แก้ตำแหน่งได้เฉพาะปีที่ตนเป็นหัวหน้าสตาฟหรือเหรัญญิก');
     if(keys.has(key(next)))fail(400,'ตำแหน่งซ้ำ');keys.add(key(next));changedYears.add(year);after.push(next);
    }
    for(const previous of before){if(!keys.has(key(previous))){const year=positionYear(previous);if(!allowedYear(year))fail(403,'ต้องเก็บตำแหน่งของปีอื่นไว้');changedYears.add(year);}}
    if(!admin&&!changedYears.size&&(!before.length||!before.some(p=>allowedYear(positionYear(p)))))fail(403,'ไม่มีสิทธิ์จัดการสมาชิกของปีนี้');
    const data={...old,...op.data,email:id,...derive(after),updatedByUid:user.uid,updatedByEmail:email};
    // Mirror fields come only from the validated positions, never the supplied role flags.
    if(Object.hasOwn(op.data,'approvedByUid')||changedYears.size){data.approvedByUid=user.uid;data.approvedByEmail=email;}
    plans.push({ref,data,op,years:[...changedYears]});
   }else{
    if(!old)fail(404,'ไม่พบคำขอ');
    const encoded=old.approvedPositionCode?positionYear({code:old.approvedPositionCode}):'';
    const year=old.academicYear||encoded;
    if(year&&encoded&&year!==encoded)fail(409,'ปีคำขอไม่ตรงกับรหัสเดิม ให้แอดมินตรวจข้อมูลก่อน');
    const nextYear=op.data?.academicYear||year;
    if(admin&&op.type==='delete'&&!nextYear){plans.push({ref,remove:true,op,years:[]});continue;}
    if(!validAcademicYear(nextYear)||(!admin&&(!year||nextYear!==year||!allowedYear(year))))fail(403,'จัดการคำขอได้เฉพาะปีตัวเอง คำขอเก่าที่ไม่มีปีให้แอดมินระบุปีก่อน');
    if(op.type==='delete'){plans.push({ref,remove:true,op,years:[nextYear]});continue;}
    if(Object.keys(op.data).some(k=>!applicationFields.has(k)))fail(400,'แก้ข้อมูลคำขอที่ไม่อนุญาต');
    const resultingCode=op.data.approvedPositionCode??old.approvedPositionCode;
    if(resultingCode&&positionYear({code:resultingCode})!==nextYear)fail(400,'รหัสตำแหน่งต้องเป็นปีเดียวกับคำขอ');
    if(op.data.status&&!['pending','approved','rejected'].includes(op.data.status))fail(400,'สถานะไม่ถูกต้อง');
    plans.push({ref,data:{...old,...op.data,academicYear:nextYear,reviewedByUid:user.uid,reviewedByEmail:email},op,years:[nextYear]});
   }
  }
  // Application state and the actual role must agree in this same transaction.
  for(const plan of plans.filter(p=>p.op.path.startsWith('staffApplications/'))){
   const original=snapshots.find(s=>s.op.path===plan.op.path).snapshot.data();
   const targetEmail=original.applicantEmail;
   if(typeof targetEmail!=='string'||targetEmail.includes('/'))fail(400,'อีเมลในคำขอไม่ถูกต้อง');
   const targetPath='staffProfiles/'+targetEmail;
   const profilePlan=plans.find(p=>p.op.path===targetPath);
   const target=profilePlan?(profilePlan.remove?null:profilePlan.data):(await tx.get(db.collection('staffProfiles').doc(targetEmail))).data();
   const applicationId=plan.op.path.split('/')[1];
   const relevant=positionsOf(target).filter(p=>p.sourceApplicationId===applicationId||(!p.sourceApplicationId&&original.approvedPositionCode&&p.code===original.approvedPositionCode));
   if(!plan.remove&&plan.data.status==='approved'){
    if(!relevant.some(p=>p.code===plan.data.approvedPositionCode&&positionYear(p)===plan.data.academicYear))fail(409,'ต้องบันทึกตำแหน่งและคำขออนุมัติพร้อมกัน');
   }else if(relevant.length)fail(409,'ต้องถอนตำแหน่งที่เกี่ยวข้องพร้อมกับเปลี่ยนหรือลบคำขอ');
  }
  const at=timestamp();
  for(const plan of plans){
   if(plan.remove)tx.delete(plan.ref);
   else{
    // The adapter's timestamp placeholders are accepted only in timestamp fields.
    const data=plan.data;for(const k of ['approvedAt','revokedAt','reviewedAt','updatedAt'])if(data[k]?.__staffServerTimestamp===true)data[k]=at;
    data.updatedAt=at;tx.set(plan.ref,data);
   }
   const isApplication = plan.op.path.startsWith('staffApplications/');
   appendAuditEvent(tx, db, {
    action: isApplication ? (plan.remove ? 'staff.application.delete' : 'staff.application.status_update') : (plan.remove ? 'staff.profile.deleted' : 'staff.profile.updated'),
    entityType: isApplication ? 'staffApplication' : 'staffProfile', entityId: plan.ref.id,
    before: snapshots.find(s=>s.op.path===plan.op.path).snapshot.data() || null, after: plan.remove ? null : plan.data,
    actor: {...user,role:'staff'}
   }, timestamp);
   tx.create(db.collection('staffYearAudit').doc(),{actorUid:user.uid,actorEmail:email,path:plan.op.path,action:plan.remove?'delete':'update',years:plan.years,at});
  }
  return {updated:plans.length};
 });
}
