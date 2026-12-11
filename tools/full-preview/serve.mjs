import http from 'node:http';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {accounts,auth,seed} from './seed.mjs';
import {createRecordPreview} from '../preview/project-record-fixture.mjs';
const port=4288,root=path.resolve('dist'),vendor=path.resolve('.local/full-site-preview/vendor');
const endpoint='http://127.0.0.1:5020/demo-sgcu-full/asia-southeast1/';
const projectFixture=createRecordPreview(Array.from({length:4},(_,i)=>({id:String(i),code:`SGCU68-${String(i+1).padStart(3,'0')}`,name:'โครงการกิจกรรมจำลอง '+(i+1),year:2568,organizationGroup:'องค์การบริหารสโมสรนิสิต',organization:'ฝ่ายกิจกรรมนิสิต',responsibleName:'ผู้ตรวจจำลอง',version:1,money:{O:100000,V:0,AJ:0},formulaInputs:{transferDirection:''},statuses:{}})));
await seed();
const toolbar=`<aside id="fullPreviewBar"><strong>เว็บทดสอบเต็ม · ข้อมูลจำลอง</strong><label>บัญชี <select id="fullPreviewRole">${Object.values(accounts).map(a=>`<option value="${a.uid}">${a.label}</option>`).join('')}<option value="guest">ยังไม่เข้าสู่ระบบ</option></select></label><label>ไปหน้า <select id="fullPreviewPage"></select></label><span id="fullPreviewStatus" role="status">กำลังเตรียมบัญชีทดสอบ…</span><span class="preview-limit">การส่งแจ้งเตือนและไฟล์ภายนอกไม่เชื่อมระบบจริง</span></aside>`;
const server=http.createServer(async(req,res)=>{
 try{
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)){res.writeHead(403).end();return;}
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' http://127.0.0.1:8320 http://127.0.0.1:9120 http://127.0.0.1:5020; frame-src 'self' blob:; object-src 'none'; form-action 'self'");
  const url=new URL(req.url,'http://127.0.0.1:'+port);
  if(url.pathname.startsWith('/preview-api/projects')){
   const token=req.headers.authorization?.replace(/^Bearer /,'');let actor;try{actor=await auth.verifyIdToken(token||'');}catch{res.writeHead(401).end(JSON.stringify({error:'กรุณาเลือกบัญชีทดสอบ'}));return;}
   const role=['admin','head68','head69'].includes(actor.uid)?'head':actor.uid==='member'?'assistant':null;
   if(!role){res.writeHead(403).end(JSON.stringify({error:'บัญชีนี้ไม่มีสิทธิ์จัดการโครงการ'}));return;}
   url.pathname='/records/'+role+url.pathname.slice('/preview-api/projects'.length);return await projectFixture(req,res,url);
  }
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
  const send=(type,value)=>{res.setHeader('Content-Type',type);res.end(req.method==='HEAD'?undefined:value);};
  if(url.pathname==='/preview/accounts')return send('application/json',JSON.stringify(accounts));
  if(url.pathname==='/preview/assets.csv')return send('text/csv; charset=utf-8','ประเภท,รหัสพัสดุ,รายการ,ที่เก็บ,อนุมัติการยืม,จำนวนทั้งหมด,ยืมอยู่,ชำรุด,คงเหลือ,หน่วย,หมายเหตุ\nอุปกรณ์,A001,ไมโครโฟนจำลอง,ห้องเก็บของ,true,10,0,0,10,ชิ้น,ข้อมูลจำลอง\n');
  if(url.pathname==='/preview/projects.csv')return send('text/csv; charset=utf-8','ปี,แหล่งข้อมูล\n');
  if(url.pathname==='/preview.js'||url.pathname==='/preview.css')return send(url.pathname.endsWith('.js')?'text/javascript':'text/css',await readFile('tools/full-preview'+url.pathname));
  if(url.pathname==='/sw.js')return send('text/javascript',"self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',()=>self.registration.unregister());");
  const base=url.pathname.startsWith('/vendor/')?vendor:root;
  const pathname=url.pathname==='/'?'/index.html':url.pathname;
  const file=path.resolve(base,decodeURIComponent(pathname.slice(base===vendor?8:1)));
  if(!file.startsWith(base+path.sep)){res.writeHead(403).end();return;}
  let data=await readFile(file);const ext=path.extname(file);
  if(['.js','.html'].includes(ext)){
   data=data.toString().replaceAll('https://www.gstatic.com/firebasejs/10.12.2/','/vendor/').replaceAll('https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js','/vendor/chart.js').replaceAll('https://cdn.jsdelivr.net/npm/papaparse@5.4.1/papaparse.min.js','/vendor/papa.js');
   data=data.replaceAll('http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/',endpoint).replace(/https:\/\/asia-southeast1-departmentwebsite-5aec1\.cloudfunctions\.net\//g,endpoint);
   if(pathname.endsWith('app.firebase-bootstrap.js'))data=data.replace("new URLSearchParams(location.search).get('meetingEmulator') === '1'",'true').replaceAll('demo-budget-meeting','demo-sgcu-full').replaceAll('127.0.0.1:9098','127.0.0.1:9120').replaceAll("'127.0.0.1', 8089","'127.0.0.1', 8320");
   if(pathname==='/meeting-room-calendar.html')data=data.replace('getFirestore,','getFirestore, connectFirestoreEmulator,').replace('initializeApp(firebaseConfig)',"initializeApp({...firebaseConfig,projectId:'demo-sgcu-full'})").replace('const db = getFirestore(app);',"const db = getFirestore(app); connectFirestoreEmulator(db,'127.0.0.1',8320);");
   if(pathname.endsWith('app.config.js'))data=data.replace('onboarding: { enabled: true','onboarding: { enabled: false').replace(/(projectSources:\s*)"https:\/\/docs.google.com[^"\n]+"/g,'$1"/preview/projects.csv"').replace(/(borrowAssets:\s*)"https:\/\/docs.google.com[^"\n]+"/g,'$1"/preview/assets.csv"').replace(endpoint+'projectLiveApi','/preview-api/projects');
   if(pathname==='/index.html')data=data.replace('</head>','<link rel="stylesheet" href="/preview.css"></head>').replace('<body>', '<body>'+toolbar).replace('</body>','<script src="/preview.js"></script></body>');
  }
  send(({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ttf':'font/ttf','.woff2':'font/woff2','.webmanifest':'application/manifest+json'})[ext]||'application/octet-stream',data);
 }catch(error){console.error('Preview:',error.message);if(!res.headersSent)res.statusCode=404;res.end('Preview resource unavailable');}
});
server.listen(port,'127.0.0.1',()=>console.log('Full test site: http://127.0.0.1:'+port+'/#account-work'));
