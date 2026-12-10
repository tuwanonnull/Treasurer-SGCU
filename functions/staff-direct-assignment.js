import {canManageAcademicYear} from './academic-years.js';
import {positionsOf, derive} from './staff-year-mutations.js';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};

// Create a review-history record directly, without requiring an applicant submission.
export async function assignStaffPosition(header,input,{auth,db,timestamp}) {
 if(!/^Bearer [^\s]+$/.test(header||''))fail(401,'กรุณาเข้าสู่ระบบ');
 let actor,token;
 try{token=await auth.verifyIdToken(header.slice(7),true);actor=await auth.getUser(token.uid)}catch{fail(401,'กรุณาเข้าสู่ระบบใหม่')}
 if(!actor||actor.disabled||!actor.emailVerified||token.email_verified!==true||actor.uid!==token.uid||actor.email?.toLowerCase()!==token.email?.toLowerCase())fail(403,'บัญชีไม่พร้อมใช้งาน');
 const {email,academicYear,positionId,requestId}=input||{};
 if(Object.keys(input||{}).some(k=>!['action','email','academicYear','positionId','requestId'].includes(k))||input?.action!=='assign'||typeof email!=='string'||! /^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(email)||email!==email.toLowerCase()||!/^25\d{2}$/.test(academicYear||'')||typeof positionId!=='string'||!positionId||positionId.includes('/')||!/^direct-[a-f0-9-]{36}$/.test(requestId||''))fail(400,'กรุณาระบุบัญชี ปี และตำแหน่งให้ครบถ้วน');
 const actorEmail=actor.email.toLowerCase();
 // Authorize before looking up another user's account.
 const authorize=async tx=>{
  const registry=(await tx.get(db.collection('systemAccess').doc('administrators'))).data();
  const profile=(await tx.get(db.collection('staffProfiles').doc(actorEmail))).data();
  if(!registry?.members?.some(m=>m.uid===actor.uid&&m.email===actorEmail)&&!canManageAcademicYear(profile,academicYear))fail(403,'เพิ่มตำแหน่งได้เฉพาะปีที่ตนเป็นหัวหน้าสตาฟหรือเหรัญญิก');
 };
 await db.runTransaction(authorize);
 let target;
 try{target=await auth.getUserByEmail(email)}catch(error){if(error.code==='auth/user-not-found')fail(404,'ไม่พบบัญชีผู้ใช้ กรุณาให้ผู้ใช้เข้าสู่ระบบก่อน');throw error}
 if(target.disabled||!target.emailVerified)fail(409,'บัญชีผู้ใช้ถูกปิดหรือยังไม่ยืนยันอีเมล');
 return db.runTransaction(async tx=>{
  await authorize(tx);
  const historyRef=db.collection('staffApplications').doc(requestId);
  const previous=(await tx.get(historyRef)).data();
  if(previous){
   if(previous.assignmentRequestActor!==actor.uid||previous.applicantUid!==target.uid||previous.academicYear!==academicYear||previous.assignmentPositionId!==positionId)fail(409,'รหัสรายการนี้ถูกใช้แล้ว');
   return {email,code:previous.approvedPositionCode,replayed:true};
  }
  const entry=(await tx.get(db.collection('staffPositionCatalog').doc(positionId))).data();
  if(!entry||entry.active===false||entry.archived===true||!entry.name)fail(400,'ตำแหน่งนี้ไม่พร้อมใช้งาน กรุณาโหลดรายการใหม่');
  const yy=String(entry.divisionCodeYY??'').padStart(2,'0'),zz=String(entry.levelCodeZZ??'').padStart(2,'0');
  if(!/^\d{2}$/.test(yy)||!/^\d{2}$/.test(zz))fail(400,'กรุณาตั้งค่ารหัสฝ่ายและระดับของตำแหน่งก่อน');
  const pages=entry.allowedPages??['login'];
  if(!Array.isArray(pages)||pages.some(p=>typeof p!=='string'))fail(400,'กรุณาตั้งค่าสิทธิ์ของตำแหน่งใหม่');
  const profileRef=db.collection('staffProfiles').doc(email),profile=(await tx.get(profileRef)).data()||{};
  if(profile.active===false||profile.disabled===true)fail(409,'โปรไฟล์สตาฟถูกปิดใช้งาน');
  const positions=positionsOf(profile),xx=academicYear.slice(-2),prefix=`SGCU${xx}.10.${yy}.${zz}-`;
  if(positions.length>=30)fail(400,'บัญชีนี้มีครบ 30 ตำแหน่งแล้ว');
  if(positions.some(p=>String(p.code||'').startsWith(prefix)&&p.active!==false&&!p.revoked&&!p.revokedAt))fail(409,'ผู้ใช้มีตำแหน่งนี้ในปีนี้แล้ว');
  const key=`${xx}-10-${yy}-${zz}`,counterRef=db.collection('staffPositionCodeCounters').doc(key);
  const counter=(await tx.get(counterRef)).data();
  const lastSeq=counter?.lastSeq??0;
  if(!Number.isSafeInteger(lastSeq)||lastSeq<0)fail(409,'เลขลำดับตำแหน่งไม่ถูกต้อง');
  const code=prefix+String(lastSeq+1).padStart(3,'0'),at=timestamp();
  // Nested array values cannot contain a Firestore serverTimestamp sentinel.
  const assignment={name:entry.name,code,academicYear,yy,zz,allowedPages:[...new Set(pages.length?pages:['login'])],sourceApplicationId:requestId,approvedAt:new Date().toISOString()};
  tx.set(counterRef,{key,xx,yy,zz,lastSeq:lastSeq+1,updatedAt:at},{merge:true});
  tx.set(profileRef,{...profile,email,name:profile.name||target.displayName||email,...derive([...positions,assignment]),approvedByUid:actor.uid,approvedByEmail:actorEmail,updatedByUid:actor.uid,updatedByEmail:actorEmail,updatedAt:at});
  tx.create(historyRef,{applicantUid:target.uid,applicantEmail:email,applicantName:profile.name||target.displayName||email,applicantNick:profile.nick||'',academicYear,status:'approved',requestedPosition:entry.name,approvedPosition:entry.name,approvedPositionCode:code,source:'direct-assignment',assignmentPositionId:positionId,assignmentRequestActor:actor.uid,createdAt:at,reviewedAt:at,reviewedByUid:actor.uid,reviewedByEmail:actorEmail,reviewedNote:'ผู้ดูแลเพิ่มตำแหน่งโดยตรง',updatedAt:at});
  tx.create(db.collection('staffYearAudit').doc(),{actorUid:actor.uid,actorEmail,path:'staffProfiles/'+email,action:'assign',targetUid:target.uid,sourceApplicationId:requestId,code,years:[academicYear],at});
  return {email,code};
 });
}
