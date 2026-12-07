import {createHash} from 'node:crypto';
function stable(value){
 if(value&&typeof value==='object'){
  if(typeof value.seconds==='number'&&typeof value.nanoseconds==='number')return {__timestamp:[value.seconds,value.nanoseconds]};
  if(value instanceof Date)return {__date:value.toISOString()};
  if(value.constructor?.name==='DocumentReference')return {__reference:value.path};
  if(Array.isArray(value))return value.map(stable);
  return Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])]));
 }return value;
}
export const documentFingerprint=data=>createHash('sha256').update(JSON.stringify(stable(data))).digest('hex');
export function prepareReviewedYearPatch({collection,id,academicYear,evidence},data){
 if(!['staffApplications','borrowAssetRequests','budgetMeetings','budgetMeetingPolls'].includes(collection)||typeof id!=='string'||!id||id.includes('/')||typeof academicYear!=='string'||!/^25\d{2}$/.test(academicYear))throw Error('Invalid reviewed year target');
 if(collection==='staffApplications'){
  const match=/^SGCU(\d{2})[.]10[.]\d{2}[.]\d{2}-\d{3,}$/.exec(data.approvedPositionCode||'');
  if(evidence!=='approved-position-code'||!match||academicYear!=='25'+match[1]||data.status!=='approved')throw Error('Staff application evidence changed');
 }else if(collection==='borrowAssetRequests'){
  const date=data.pickupDate,valid=/^\d{4}-\d{2}-\d{2}$/.test(date||'')&&Number.isFinite(new Date(date+'T00:00:00Z').getTime())&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;
  const [y,m]=String(date||'').split('-').map(Number);
  if(evidence!=='pickup-date'||data.borrowProjectId||!valid||String(y+(m>=6?543:542))!==academicYear)throw Error('Borrow pickup evidence changed');
 }else if(!evidence?.startsWith('user-confirmed-')||data.status!=='closed'||data.academicYear&&data.academicYear!==academicYear)throw Error('Legacy meeting evidence changed; review again');
 if(data.academicYear===academicYear)return null;
 return {path:collection+'/'+id,patch:{academicYear},before:{academicYearPresent:Object.hasOwn(data,'academicYear'),...(Object.hasOwn(data,'academicYear')?{academicYear:data.academicYear}:{})},expectedFingerprint:documentFingerprint(data),evidence};
}
