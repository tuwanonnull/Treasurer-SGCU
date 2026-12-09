import { createHash } from 'node:crypto';
import {validateSignerNameParts,matchingSignerNameParts} from './document-signer-names.js';
const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
export const validAcademicYear = year => typeof year === 'string' && /^2[5-9]\d{2}$/.test(year);
export function academicYearPeriod(year) {
  if (!validAcademicYear(year)) fail(400, 'ปีการศึกษาต้องเป็น พ.ศ. 2500–2999');
  const ce = Number(year) - 543;
  return {startsOn:`${ce}-06-01`, endsOn:`${ce + 1}-05-31`, timeZone:'Asia/Bangkok'};
}
export function canManageAcademicYear(profile, year) {
  if (!profile || profile.active === false || profile.disabled === true) return false;
  const positions = Array.isArray(profile.positions) && profile.positions.length ? profile.positions : [{...(profile.active===false?{active:false}:{}),...(profile.revoked===true?{revoked:true}:{}),...(profile.revokedAt?{revokedAt:profile.revokedAt}:{}),name:profile.position,code:profile.positionCode,academicYear:profile.academicYear}];
  return positions.some(position => {
    if (position.active === false || position.revoked === true || position.revokedAt) return false;
    const code = /^(?:SGCU)(\d{2})\.10\.(\d{2})\.(\d{2})-\d{3,}$/.exec(position.code || position.positionCode || '');
    const fromCode = code ? '25' + code[1] : '';
    const explicit = position.academicYear;
    if (explicit && (!validAcademicYear(explicit) || (fromCode && explicit !== fromCode))) return false;
    if ((explicit || fromCode) !== year) return false;
    const name = String(position.name || position.position || '').trim();
    return (code?.[2] === '00' && code?.[3] === '01') || ['หัวหน้าสตาฟ','เหรัญญิก'].includes(name);
  });
}
const signerFields=['viceRectorName','treasurerName','treasurerPhone','presidentName','approvalMeetingBody'];
const signerRow = value => value ? Object.fromEntries(signerFields.map(key=>[key,String(value[key]||'').trim()])) : null;
const storedSignerRow=value=>{const row=signerRow(value),nameParts=matchingSignerNameParts(value);return row&&Object.keys(nameParts).length?{...row,nameParts}:row;};
const signerRevision = value => createHash('sha256').update(JSON.stringify(storedSignerRow(value))).digest('hex');
const cleanSigners = value => {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k => !['viceRectorName','treasurerName','treasurerPhone','presidentName','approvalMeetingBody'].includes(k))) fail(400, 'ข้อมูลผู้ลงนามไม่ถูกต้อง');
  const result = {};
  for (const key of ['viceRectorName','treasurerName','treasurerPhone','presidentName','approvalMeetingBody']) {
    if (typeof value[key] !== 'string' || !value[key].trim() || value[key].trim().length > 160) fail(400, 'กรุณากรอกข้อมูลผู้ลงนามและหน่วยงานอนุมัติให้ครบ');
    result[key] = value[key].trim();
  }
  if(result.approvalMeetingBody==='องค์การบริหารสโมสรนิสิต')result.approvalMeetingBody='คณะกรรมการบริหารสโมสรนิสิตจุฬาลงกรณ์มหาวิทยาลัย';
  result.treasurerPhone=result.treasurerPhone.replace(/[\s-]/g,'');
  if (!/^0\d{9}$/.test(result.treasurerPhone)) fail(400, 'เบอร์โทรเหรัญญิกต้องมี 10 หลัก เริ่มด้วย 0');
  if (!['สภานิสิต','องค์การบริหารสโมสรนิสิต','คณะกรรมการบริหารสโมสรนิสิตจุฬาลงกรณ์มหาวิทยาลัย'].includes(result.approvalMeetingBody)) fail(400, 'หน่วยงานอนุมัติไม่ถูกต้อง');
  return result;
};
export async function manageAcademicYears(header, input, {auth,db,timestamp}) {
  if (!/^Bearer [^\s]+$/.test(header || '')) fail(401, 'กรุณาเข้าสู่ระบบ');
  let user, token;
  try {token=await auth.verifyIdToken(header.slice(7),true);user=await auth.getUser(token.uid);} catch {fail(401,'กรุณาเข้าสู่ระบบใหม่');}
  if (!user || user.disabled || !user.emailVerified || token.email_verified !== true || user.uid !== token.uid || user.email?.toLowerCase() !== token.email?.toLowerCase()) fail(403,'บัญชีไม่พร้อมใช้งาน');
  const {action,year,version}=input || {};
  const fields={get:['action','year'],prepare:['action','year','version','revision'],saveDraft:['action','year','version','signers'],open:['action','year','version','reviewed'],getSigners:['action','year'],saveSigners:['action','year','revision','signers','nameParts']};
  if (!fields[action] || Object.keys(input).some(k=>!fields[action].includes(k)) || !validAcademicYear(year)) fail(400,'คำขอหรือปีการศึกษาไม่ถูกต้อง');
  if (['saveDraft','prepare','open'].includes(action) && (!Number.isSafeInteger(version) || version < 0)) fail(400,'กรุณาโหลดข้อมูลปีใหม่ก่อนบันทึก');
  if(['saveSigners','prepare'].includes(action)&& !/^[a-f0-9]{64}$/.test(input.revision||''))fail(400,'กรุณาโหลดผู้ลงนามก่อนบันทึก');
  let signers=['saveDraft','saveSigners'].includes(action)?cleanSigners(input.signers):null;
  const suppliedParts=action==='saveSigners'&&input.nameParts!==undefined?validateSignerNameParts(input.nameParts,signers):null;
  if (action==='open' && input.reviewed !== true) fail(400,'กรุณายืนยันว่าได้ตรวจข้อมูลของปีนี้แล้ว');
  const email=user.email.toLowerCase();
  return db.runTransaction(async tx=>{
    const registry=await tx.get(db.collection('systemAccess').doc('administrators'));
    const profile=await tx.get(db.collection('staffProfiles').doc(email));
    const admin=registry.data()?.members?.some(m=>m.uid===user.uid&&m.email===email)===true;
    const staff=profile.data();
    const reader=admin || (profile.exists && staff.active!==false && staff.disabled!==true && (staff.positions?.length>0 || !!staff.positionCode || ['0','1'].includes(staff.role)));
    if (!reader) fail(403,'เฉพาะเจ้าหน้าที่');
    const canManage=admin || canManageAcademicYear(staff,year);
    if(!['get','getSigners'].includes(action)&&!canManage)fail(403,'จัดการได้เฉพาะปีที่เป็นหัวหน้าสตาฟหรือเหรัญญิก');
    const settingsRef=db.collection('appSettings').doc('global');
    const settings=await tx.get(settingsRef);
    const currentSigners=settings.data()?.config?.documents?.signersByAcademicYear?.[year] || null;
    const revision=signerRevision(currentSigners);
    const signerDto=value=>({year,signers:signerRow(value),nameParts:matchingSignerNameParts(value),revision:signerRevision(value),canManage});
    const writeSigners=(value,at)=>{
      const previous=settings.data()||{},config=previous.config||{},documents=config.documents||{};
      // Replace just the selected row in the transaction's settings snapshot, including removed parts.
      tx.set(settingsRef,{...previous,config:{...config,documents:{...documents,signersByAcademicYear:{...documents.signersByAcademicYear,[year]:value}}},updatedAt:at});
    };
    if(action==='getSigners')return signerDto(currentSigners);
    if(action==='prepare'){if(input.revision!==revision)fail(409,'ผู้ลงนามเปลี่ยนแล้ว กรุณาโหลดข้อมูลปีและตรวจใหม่');signers={...cleanSigners(signerRow(currentSigners)),...(Object.keys(matchingSignerNameParts(currentSigners)).length?{nameParts:matchingSignerNameParts(currentSigners)}:{})};}
    if(action==='saveSigners'){
      if(input.revision!==revision)fail(409,'ข้อมูลผู้ลงนามเปลี่ยนแล้ว กรุณาโหลดและตรวจสอบใหม่');
      const nameParts=suppliedParts??matchingSignerNameParts({...signers,nameParts:currentSigners?.nameParts});
      if(Object.keys(nameParts).length)signers={...signers,nameParts};
      const at=timestamp();writeSigners(signers,at);
      tx.create(db.collection('academicYearAudit').doc(),{action,year,actorUid:user.uid,actorEmail:email,previousRevision:revision,revision:signerRevision(signers),previousSigners:signerRow(currentSigners),previousNameParts:matchingSignerNameParts(currentSigners),signers:signerRow(signers),nameParts:matchingSignerNameParts(signers),at});
      return signerDto(signers);
    }
    const ref=db.collection('academicYears').doc(year),snap=await tx.get(ref),record=snap.data();
    const dto=data=>({year,...academicYearPeriod(year),status:data?.status||'unprepared',version:data?.version||0,signers:data?.signers||null,openedBy:data?.openedBy||null,currentSigners:signerRow(currentSigners),revision,reviewReady:data?.status==='draft'&&data.signerRevision===revision&&signerRevision(data.signers)===revision,canManage});
    if(action==='get')return dto(record);
    if(record?.status==='open') {
      if(action==='open'&&record.openedFromVersion===version)return dto(record);
      fail(409,'ปีนี้เปิดแล้ว ไม่สามารถแก้ข้อมูลเตรียมเปิดปีได้');
    }
    if((record?.version||0)!==version)fail(409,'ข้อมูลมีการเปลี่ยนแปลง กรุณาโหลดและตรวจทานใหม่');
    if(action==='open'&&record?.status!=='draft')fail(409,'กรุณาบันทึกข้อมูลเตรียมเปิดปีก่อน');
    if(action==='open'){cleanSigners(signerRow(record.signers));if(record.signerRevision!==revision)fail(409,'ผู้ลงนามของปีนี้เปลี่ยนแล้ว กรุณาบันทึกข้อมูลเตรียมปีและตรวจทานใหม่');}
    const at=timestamp();
    const next={year,...academicYearPeriod(year),version:version+1,status:action==='open'?'open':'draft',signerRevision:revision,signers:signers||record.signers,updatedAt:at,updatedBy:email,
      ...(action==='open'?{openedAt:at,openedBy:email,openedFromVersion:version}:{})};
    if(action==='open')writeSigners(record.signers,at);
    tx.set(ref,next);
    tx.create(db.collection('academicYearAudit').doc(),{action,year,actorUid:user.uid,actorEmail:email,version:next.version,at});
    return action==='open'?{...dto(next),currentSigners:signerRow(record.signers),revision:signerRevision(record.signers)}:dto(next);
  });
}
