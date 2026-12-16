import {createHash,randomUUID} from 'node:crypto';
import {PilotError} from './model.mjs';
import {normalizeRecordField,seedRecord,validateRecordState} from './record-model.mjs';
export const IMPORT_COLUMNS=['B','C','D','E','F','H','I','J','K','L','M','N','O'];
export const importCodeKey=value=>value.trim().toLocaleLowerCase('th-TH');
export function previewRecordImport(rows,existingCodes,datasetId){
 if(!Array.isArray(rows)||!rows.length||rows.length>100)throw new PilotError(400,'นำเข้าได้ครั้งละ 1–100 รายการ');
 const seen=new Map(),existing=new Set(existingCodes.map(importCodeKey)),errors=[],normalized=[];
 for(const [index,row] of rows.entries()){
  if(!row||!Number.isSafeInteger(row.rowNumber)||row.rowNumber<1||!row.fields||typeof row.fields!=='object'||Array.isArray(row.fields)||Object.keys(row).some(k=>!['rowNumber','fields'].includes(k))||Object.keys(row.fields).some(k=>!IMPORT_COLUMNS.includes(k)))throw new PilotError(400,'รูปแบบแถวนำเข้าไม่ถูกต้อง');
  const fields={};
  for(const col of IMPORT_COLUMNS){try{fields[col]=normalizeRecordField(col,row.fields[col]??'');}catch(error){errors.push({rowNumber:row.rowNumber,column:col,message:error.message});}}
  const code=fields.B;
  if(code){const key=importCodeKey(code);if(existing.has(key))errors.push({rowNumber:row.rowNumber,column:'B',message:'รหัสนี้มีอยู่แล้วในระบบ'});if(seen.has(key)){
    errors.push({rowNumber:row.rowNumber,column:'B',message:`รหัสซ้ำกับแถว ${seen.get(key).rowNumber}`});
    if(!seen.get(key).flagged){errors.push({rowNumber:seen.get(key).rowNumber,column:'B',message:`รหัสซ้ำกับแถว ${row.rowNumber}`});seen.get(key).flagged=true;}
   }else seen.set(key,{rowNumber:row.rowNumber,flagged:false});}
  normalized.push({rowNumber:row.rowNumber,fields});
 }
 const previewHash=createHash('sha256').update(JSON.stringify({datasetId,rows:normalized})).digest('hex');
 return {rows:normalized,errors,canImport:errors.length===0,count:rows.length,previewHash,datasetId};
}
export function createImportedRecord(fields,users){
 const record=seedRecord({id:'PROJECT68:'+randomUUID(),code:fields.B,name:fields.C,organization:fields.E,organizationGroup:fields.F,money:{O:null,V:null,AJ:null},statuses:{},formulaInputs:{version:1,hasLoanDocument:false,advanceRate:null}}, {},users);
 Object.assign(record.fields,fields);
 return validateRecordState(record,users);
}
