export const signerNameKeys=['viceRectorName','presidentName','treasurerName'];
export function composeSignerName(parts){
 const clean=key=>String(parts?.[key]||'').trim();
 return [clean('prefix')+clean('firstName'),clean('lastName')].filter(Boolean).join(' ');
}
export function validateSignerNameParts(input,signers){
 const fail=()=>{throw Object.assign(Error('กรอกยศ/คำนำหน้า ชื่อ และนามสกุลให้ตรงกับชื่อเต็ม'),{status:400});};
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(key=>!signerNameKeys.includes(key)))fail();
 const result={};
 for(const key of signerNameKeys){
  if(!Object.hasOwn(input,key))continue;
  const parts=input[key];
  if(!parts||typeof parts!=='object'||Array.isArray(parts)||Object.keys(parts).some(k=>!['prefix','firstName','lastName'].includes(k)))fail();
  const row={};for(const field of ['prefix','firstName','lastName']){
   if(typeof parts[field]!=='string'||parts[field].length>(field==='prefix'?80:100))fail();
   row[field]=parts[field].trim();
  }
  if(!row.firstName||!row.lastName||composeSignerName(row)!==signers?.[key])fail();
  result[key]=row;
 }
 return result;
}
// Only return parts that still describe the full name used by documents.
export function matchingSignerNameParts(value){
 const result={};
 for(const key of signerNameKeys){
  try{if(value?.nameParts?.[key])Object.assign(result,validateSignerNameParts({[key]:value.nameParts[key]},value));}catch{}
 }
 return result;
}
