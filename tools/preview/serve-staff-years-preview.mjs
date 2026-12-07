// Local fixtures only; uses the production business function without Firebase.
import http from 'node:http';
import {budgetPreview} from './budget-years-preview.mjs';
import {borrowPreview} from './borrow-years-preview.mjs';
import {createAcademicYearTestRuntime} from '../lib/academic-year-test-runtime.mjs';
import {mutateStaffYears} from '../../functions/staff-year-mutations.js';
const path='staffProfiles/member@example.com';
const position=year=>({name:'ผู้ช่วยเหรัญญิก',code:`SGCU${year.slice(-2)}.10.01.04-001`,academicYear:year,allowedPages:[]});
let runtime;
function reset(){runtime=createAcademicYearTestRuntime();runtime.records.set(path,{email:'member@example.com',positions:['2568','2569'].map(position)});}
reset();
const page=`<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ทดลองสิทธิ์สตาฟรายปี</title><style>body{font:17px system-ui;max-width:760px;margin:40px auto;padding:20px;background:#f8fafc;color:#1e293b}section{background:white;border:1px solid #ddd;border-radius:12px;padding:22px}select,button{font:inherit;padding:10px;margin:6px}button{cursor:pointer}li{padding:8px}#message{min-height:50px;white-space:pre-wrap}</style><a href="/">← กลับไปทดสอบยืมพัสดุ</a> · <a href="/budget">ทดสอบงบประมาณ</a><h1>ทดลองสิทธิ์สตาฟรายปี</h1><p>ข้อมูลจำลองในเครื่อง ไม่เชื่อมข้อมูลจริง</p><section><p>1. เลือกผู้ดำเนินการและปี<br>2. ลองถอนตำแหน่ง — ตำแหน่งปีอื่นต้องยังอยู่<br>3. ลองจัดการปีที่ไม่มีสิทธิ์ — ระบบต้องปฏิเสธ</p><label>ผู้ดำเนินการ <select id="actor"><option value="head68">เหรัญญิก ปี 2568</option><option value="head69">เหรัญญิก ปี 2569</option><option value="admin">แอดมินระบบ</option><option value="staff">สตาฟทั่วไป</option></select></label><br><label>ปีที่จัดการ <select id="year"><option>2568</option><option>2569</option></select></label><p>สมาชิกตัวอย่าง: member@example.com</p><ul id="roles"></ul><button data-action="remove">ถอนตำแหน่งปีที่เลือก</button><button data-action="add">เพิ่มตำแหน่งปีที่เลือก</button><button data-action="reset">เริ่มทดสอบใหม่</button><p id="message" role="status"></p></section><script>
const roles=document.querySelector('#roles'),message=document.querySelector('#message');
async function run(action){const buttons=[...document.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);try{const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,actor:document.querySelector('#actor').value,year:document.querySelector('#year').value})});const result=await response.json();roles.replaceChildren(...result.positions.map(p=>{const li=document.createElement('li');li.textContent=p.name+' · ปี '+p.academicYear;return li}));message.textContent=result.message;message.style.color=response.ok?'#047857':'#b91c1c';}catch{message.textContent='ติดต่อหน้าทดลองไม่ได้ กรุณาเปิดเซิร์ฟเวอร์อีกครั้ง';}finally{buttons.forEach(b=>b.disabled=false)}}
document.querySelectorAll('button').forEach(b=>b.onclick=()=>run(b.dataset.action));run('read');</script></html>`;
http.createServer(async(req,res)=>{
 if(await budgetPreview(req,res)) return;
 if(await borrowPreview(req,res)) return;
 if(req.method==='GET'&&req.url==='/staff'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(page);return;}
 if(req.method!=='POST'||req.url!=='/api'){res.writeHead(404);res.end();return;}
 let status=200,message='พร้อมทดสอบ';try{
 let body='';for await(const chunk of req){body+=chunk;if(body.length>4096)throw Error('ข้อมูลมากเกินไป');}
 const {action,actor,year}=JSON.parse(body);
 if(action==='reset'){reset();message='เริ่มใหม่: สมาชิกมีตำแหน่งทั้งสองปี';}
 else if(['add','remove'].includes(action)){
 if(!['2568','2569'].includes(year))throw Error('ปีไม่ถูกต้อง');
 const expected=structuredClone(runtime.records.get(path));
 const positions=expected.positions.filter(p=>p.academicYear!==year);if(action==='add')positions.push(position(year));
 await mutateStaffYears('Bearer '+actor,{operations:[{path,type:'set',expected,data:{positions}}]},{auth:runtime.auth,db:runtime.db,timestamp:()=>new Date().toISOString()});message='บันทึกสำเร็จ';
 }else if(action!=='read')throw Error('คำสั่งไม่ถูกต้อง');
 }catch(error){status=error.status||400;message=error.message;}
 res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({message,positions:runtime.records.get(path).positions}));
}).listen(Number(process.env.PORT||4200),'127.0.0.1',()=>console.log('Safe staff year preview: http://127.0.0.1:'+ (process.env.PORT||4200)));
