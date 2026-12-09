// Preview-only structured names. Production still consumes a full-name string.
export const signerNameKeys=['viceRectorName','presidentName','treasurerName'];
export function composeSignerName(parts){
 const clean=key=>String(parts?.[key]||'').trim();
 if(Object.hasOwn(parts||{},'prefix'))return [clean('prefix')+clean('firstName'),clean('lastName')].filter(Boolean).join(' ');
 return [clean('rank'),clean('title')+clean('firstName'),clean('lastName')].filter(Boolean).join(' ');
}
export function validateSignerNameParts(input,signers){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(key=>!signerNameKeys.includes(key)))throw Error('ข้อมูลชื่อผู้ลงนามไม่ถูกต้อง');
 const output={};
 for(const [key,parts] of Object.entries(input)){
  if(!parts||typeof parts!=='object'||Array.isArray(parts)||Object.keys(parts).some(p=>!(Object.hasOwn(parts,'prefix')?['prefix','firstName','lastName']:['rank','title','firstName','lastName']).includes(p)))throw Error('ส่วนประกอบชื่อไม่ถูกต้อง');
  const row={};for(const part of (Object.hasOwn(parts,'prefix')?['prefix','firstName','lastName']:['rank','title','firstName','lastName'])){if(typeof parts[part]!=='string'||parts[part].length>160)throw Error('ข้อมูลชื่อไม่ถูกต้อง');row[part]=parts[part].trim();}
  if(!row.firstName||!row.lastName||composeSignerName(row)!==signers?.[key])throw Error('กรอกชื่อและนามสกุลให้ครบและตรงกับชื่อเต็ม');
  output[key]=row;
 }
 return output;
}
