import {PilotError} from './model.mjs';
const fail=(ok,message)=>{if(!ok)throw new PilotError(400,message);};
const types=new Set(['project','date-change','purchase-change','other']);
function validateURL(value){
 fail(typeof value==='string'&&value.length<=2000,'ลิงก์ต้องยาวไม่เกิน 2,000 ตัวอักษร');
 let url;try{url=new URL(value);}catch{fail(false,'ลิงก์ไม่ถูกต้อง');}
 fail(['https:','http:'].includes(url.protocol)&&!url.username&&!url.password,'ใช้ลิงก์ http หรือ https ที่ไม่มีข้อมูลเข้าสู่ระบบเท่านั้น');
 return value;
}
// Keep the existing single-URL representation valid for imported records and backups.
export function normalizeProjectLinks(value){
 fail(typeof value==='string'&&value.length<=50000,'ข้อมูลไฟล์โครงการยาวเกินกำหนด');
 const text=value.trim();if(!text)return '';
 if(!text.startsWith('['))return validateURL(text);
 let items;try{items=JSON.parse(text);}catch{fail(false,'รายการลิงก์ไม่ถูกต้อง');}
 fail(Array.isArray(items)&&items.length<=20,'เพิ่มลิงก์ได้ไม่เกิน 20 รายการ');
 const normalized=items.map(item=>{
  fail(item&&typeof item==='object'&&!Array.isArray(item)&&Object.keys(item).every(key=>['type','title','url'].includes(key))&&types.has(item.type),'ประเภทไฟล์ไม่ถูกต้อง');
  fail(typeof item.title==='string'&&item.title.trim().length<=120,'ชื่อไฟล์ต้องยาวไม่เกิน 120 ตัวอักษร');
  fail(typeof item.url==='string','ลิงก์ไม่ถูกต้อง');
  return {type:item.type,title:item.title.trim(),url:validateURL(item.url.trim())};
 });
 return normalized.length?JSON.stringify(normalized):'';
}
