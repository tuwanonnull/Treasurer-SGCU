import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {createAcademicYearTestRuntime} from '../lib/academic-year-test-runtime.mjs';
let runtime=createAcademicYearTestRuntime();
const read=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 try{
  if(req.url==='/reset'&&req.method==='POST'&&req.headers['content-type']==='application/json'){runtime=createAcademicYearTestRuntime();res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({reset:true}));return;}
  if(req.url==='/api'&&req.method==='POST'){
   let body='';for await(const chunk of req){body+=chunk;if(body.length>4096){res.writeHead(413);res.end();return;}}
   try{const result=await runtime.call(req.headers.authorization?.replace('Bearer ',''),JSON.parse(body));res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));}
   catch(error){res.writeHead(error.status||500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:error.message}));}return;
  }
  if(req.url==='/signers.js'){res.setHeader('Content-Type','text/javascript');res.end(await read('web/js/features/project/app.document-signers.js'));return;}
  if(req.url==='/year.js'){res.setHeader('Content-Type','text/javascript');res.end(await read('web/js/features/staff/app.academic-years.js'));return;}
  if(req.url!=='/'||req.method!=='GET'){res.writeHead(404);res.end();return;}
  const partial=await read('web/partials/staff-approval.html'),start=partial.indexOf('<section id="academicYearPanel"'),panel=partial.slice(start,partial.indexOf('</section>',start)+10);
  const signerSource=await read('web/partials/project-live-staff.html'),signerStart=signerSource.indexOf('<form id="documentSignerSettingsForm"'),signerForm=signerSource.slice(signerStart,signerSource.indexOf('</form>',signerStart)+7);
  res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Content-Security-Policy',"default-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:");
  res.end(`<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ทดลองเปิดปีการศึกษา</title><style>${await read('dist/css/style.css')}\n${await read('web/css/pages/staff-management-layout.css')}</style><main style="max-width:760px;margin:auto;padding:20px"><h1>ทดลองเตรียมและเปิดปีการศึกษา</h1><button id="previewResetYear" type="button">เริ่มทดสอบปีใหม่</button><p>ข้อมูลจำลองเท่านั้น ไม่กระทบเว็บจริง — ตัวอย่าง: ปี 2569 ใช้บัญชีเหรัญญิกปี 2569</p><label for="testActor">บัญชีที่ทดลอง</label><select id="testActor" class="login-input"><option value="head69">เหรัญญิกปี 2569</option><option value="head68">เหรัญญิกปี 2568</option><option value="staff">เจ้าหน้าที่ทั่วไป</option><option value="admin">แอดมินระบบ</option></select><p>ตั้งค่าผู้ลงนามที่หน้าเอกสาร → โหลดข้อมูลปี → ใช้ข้อมูลนี้เตรียมเปิดปี → ตรวจทานและยืนยัน</p>${panel}<section class="panel"><button id="previewReturnYear" type="button">← กลับไปตรวจข้อมูลปี</button><h2>ผู้ลงนามเอกสารรายปี</h2><p id="documentSignerSettingsMessage" role="status"></p>${signerForm}</section></main><script>
 const listeners=[];const auth={currentUser:null,app:{options:{projectId:'demo-budget-meeting'}}};
 function selectActor(){const id=document.getElementById('testActor').value;auth.currentUser={uid:id,email:id+'@example.com',getIdToken:async()=>id};listeners.forEach(fn=>fn(auth.currentUser));}
 window.sgcuAuth={auth,onAuthStateChanged:(_,fn)=>{listeners.push(fn);fn(auth.currentUser)}};selectActor();
 document.getElementById('testActor').onchange=selectActor;
 document.getElementById('previewReturnYear').onclick=()=>document.getElementById('academicYearPanel').scrollIntoView({behavior:'smooth'});
 document.getElementById('academicYearEditSigners').addEventListener('click',()=>setTimeout(()=>{window.dispatchEvent(new CustomEvent('sgcu:page-active',{detail:{page:'project-live-staff'}}));document.getElementById('documentSignerSettingsForm').scrollIntoView({behavior:'smooth'});},0));
 const originalFetch=window.fetch.bind(window);window.fetch=(_,options)=>originalFetch('/api',options);
 document.getElementById('previewResetYear').onclick=async()=>{if(!confirm('คืนข้อมูลจำลองผู้ลงนามและปีทั้งหมด เพื่อเริ่มใหม่?'))return;const response=await originalFetch('/reset',{method:'POST',headers:{'Content-Type':'application/json'}});if(response.ok)location.reload();};
 </script><script defer src="/year.js"></script><script defer src="/signers.js"></script></html>`);
 }catch{res.writeHead(500);res.end('Preview unavailable');}
});
server.listen(Number(process.env.PORT||4198),'127.0.0.1',()=>console.log('Academic year preview: http://127.0.0.1:'+(process.env.PORT||4198)+'/'));
