// Local emulator only: UI mutations are authorized by the actual Firestore rules.
import {readFile} from 'node:fs/promises';
import {deriveBorrowAcademicYears} from '../../functions/borrow-year-access.js';
const host=process.env.FIRESTORE_EMULATOR_HOST;
const project='demo-budget-meeting',root=`projects/${project}/databases/(default)/documents`;
const base=`http://${host}/v1/${root}`;
const emails={head68:'preview-head68@chula.ac.th',head69:'preview-head69@chula.ac.th',admin:'preview-admin@chula.ac.th',user:'preview-user@chula.ac.th'};
const token=actor=>[{alg:'none',typ:'JWT'},{aud:project,iss:`https://securetoken.google.com/${project}`,sub:emails[actor],user_id:emails[actor],email:emails[actor],email_verified:true,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.';
const value=v=>Array.isArray(v)?{arrayValue:{values:v.map(value)}}:typeof v==='object'?{mapValue:{fields:fields(v)}}:typeof v==='number'?{integerValue:String(v)}:typeof v==='boolean'?{booleanValue:v}:{stringValue:v};
const fields=v=>Object.fromEntries(Object.entries(v).map(([k,v])=>[k,value(v)]));
const decode=v=>'mapValue'in v?Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,v])=>[k,decode(v)])):'arrayValue'in v?(v.arrayValue.values||[]).map(decode):'integerValue'in v?Number(v.integerValue):v.stringValue??v.booleanValue;
const write=(path,data,mask)=>({update:{name:root+'/'+path,fields:fields(data)},...(mask?{updateMask:{fieldPaths:mask}}:{})});
async function commit(actor,writes){const r=await fetch(base+':commit',{method:'POST',headers:{Authorization:'Bearer '+(actor==='owner'?'owner':token(actor)),'Content-Type':'application/json'},body:JSON.stringify({writes})});if(!r.ok){const error=Error(r.status===403?'ไม่มีสิทธิ์จัดการรายการปีนี้ — สถานะและยอดจองไม่เปลี่ยน':'บันทึกไม่สำเร็จ กรุณาเริ่มกรณีทดสอบใหม่');error.status=r.status;throw error;}}
async function read(path){const r=await fetch(base+'/'+path,{headers:{Authorization:'Bearer owner'}});if(!r.ok)throw Error('ไม่พบข้อมูลจำลอง กรุณาเลือกกรณีทดสอบ');return decode({mapValue:{fields:(await r.json()).fields}});}
const requestPath='borrowAssetRequests/preview-annual-request',stockPath='borrowAssetStockReservations/preview-annual-stock';
export const cases={own:{title:'1. จัดการปีตัวเอง',actor:'head68',date:'2026-05-31',expected:'กดอนุมัติ → สถานะเป็น “อนุมัติแล้ว” และยอดจองเพิ่มเป็น 1'},other:{title:'2. จัดการข้ามปี',actor:'head68',date:'2026-06-01',expected:'กดอนุมัติ → ระบบปฏิเสธ สถานะยัง “รออนุมัติ” และยอดจองยังเป็น 0'},admin:{title:'3. แอดมินจัดการทุกปี',actor:'admin',date:'2026-06-01',expected:'กดอนุมัติ → แอดมินอนุมัติรายการปี 2569 ได้'},boundary:{title:'4. วันตัดปีการศึกษา',actor:'admin',date:'2026-05-31',expected:'เปลี่ยนวันรับเป็น 01/06/2026 แล้วกดบันทึกวันรับ → ปีเปลี่ยนจาก 2568 เป็น 2569'},linked:{title:'5. โครงการเก่า รับของปีใหม่',actor:'head68',date:'2026-10-05',linked:true,expected:'ปีต้องเป็น 2568 ตามโครงการ แม้รับของเดือนตุลาคม 2569 จากนั้นกดอนุมัติได้'}};
const academicYear=date=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||new Date(date).toISOString().slice(0,10)!==date)throw Error('วันที่ไม่ถูกต้อง');const [y,m]=date.split('-').map(Number);return String(y+(m>=6?543:542));};
let scenario='own';
async function seed(id){const c=cases[id];if(!c)throw Error('กรณีทดสอบไม่ถูกต้อง');const writes=[];for(const actor of ['head68','head69']){const positions=[{name:'เหรัญญิก',code:`SGCU${actor.slice(-2)}.10.00.01-001`,allowedPages:['borrow-assets-staff']}];writes.push(write('staffProfiles/'+emails[actor],{role:'0',positions,borrowAcademicYears:deriveBorrowAcademicYears(positions)}));}writes.push(write('systemAdminGrants/'+emails.admin,{uid:emails.admin,email:emails.admin,active:true}),write('borrowProjects/preview-annual-project',{name:'โครงการตัวอย่างปี 2568',academicYear:'2568',active:true}),write(stockPath,{reserved:0}),write(requestPath,{requesterEmail:emails.user,status:'pending',pickupDate:c.date,academicYear:c.linked?'2568':academicYear(c.date),borrowProjectId:c.linked?'preview-annual-project':'',borrowProjectName:c.linked?'โครงการตัวอย่างปี 2568':'',projectName:'องค์การบริหารสโมสรนิสิต'}));await commit('owner',writes);scenario=id;}
let queue=Promise.resolve(),initialized=false;
export async function borrowPreview(req,res){
 if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(await readFile(new URL('./borrow-years-preview.html',import.meta.url)));return true;}
 if(req.url!=='/borrow-api')return false;
 const job=queue.then(async()=>{let status=200,message='พร้อมทดสอบ',state;try{
 if(!/^127\.0\.0\.1:\d+$/.test(host||'')||process.env.GCLOUD_PROJECT!==project)throw Error('กรุณาเปิดหน้าทดสอบพร้อม Firestore Emulator ตามคำสั่ง preview:annual');
 if(req.method!=='POST')throw Error('รองรับ POST เท่านั้น');
 let body='';for await(const chunk of req){body+=chunk;if(body.length>4096)throw Error('ข้อมูลมากเกินไป');}const input=JSON.parse(body);
 if(!initialized){await seed('own');initialized=true;}
 if(input.action==='scenario'){await seed(input.scenario);message='เริ่มกรณีทดสอบใหม่แล้ว';}
 else if(input.action==='approve'||input.action==='date'){
 if(!Object.hasOwn(emails,input.actor)||input.actor==='user')throw Error('ผู้ดำเนินการไม่ถูกต้อง');
 const data=await read(requestPath),stock=await read(stockPath);
 if(input.action==='approve'){
 if(data.status!=='pending')throw Error('รายการนี้อนุมัติแล้ว กดเริ่มกรณีนี้ใหม่เพื่อทดสอบซ้ำ');
 await commit(input.actor,[write(requestPath,{status:'approved'},['status']),write(stockPath,{reserved:stock.reserved+1})]);message='อนุมัติสำเร็จ';
 }else{const dateYear=academicYear(input.date);const year=data.borrowProjectId?data.academicYear:dateYear;await commit(input.actor,[write(requestPath,{pickupDate:input.date,academicYear:year},['pickupDate','academicYear'])]);message='บันทึกวันรับแล้ว';}
 }else if(input.action!=='read')throw Error('คำสั่งไม่ถูกต้อง');
 }catch(e){status=e.status||400;message=e.message;}
 if(initialized){try{state={request:await read(requestPath),stock:await read(stockPath),scenario,expected:cases[scenario].expected};}catch{status=503;message='ฐานข้อมูลจำลองไม่พร้อม กรุณาเปิดเซิร์ฟเวอร์ทดสอบอีกครั้ง';}}
 res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify({message,...state}));});queue=job.catch(()=>{});await job;return true;
}
