import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {manageRetention,processStaff,sweepRetention} from '../../functions/retention-service.js';
import {derive} from '../../functions/staff-year-mutations.js';
import {DAY} from '../../functions/retention-policy.js';
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Local emulator required. Never connect this preview to production.');
const project='demo-retention-preview',db=getFirestore(initializeApp({projectId:project})),port=Number(process.env.RETENTION_PREVIEW_PORT||4286);
const initialNow=Date.parse('2026-12-10T09:00:00+07:00');let now=initialNow;
const users=Object.fromEntries(['admin','head68','head69','member','expired'].map(uid=>[uid,{uid,email:uid+'@example.com',emailVerified:true}]));
const auth={verifyIdToken:async uid=>{if(!users[uid])throw Error('Unknown demo user');return {...users[uid],email_verified:true};},getUser:async uid=>users[uid]};
const set=(path,d)=>db.doc(path).set(d);
async function reset(){
 now=initialNow;
 // This app is hard-coded to a separate demo project and requires a loopback emulator.
 for(const c of await db.listCollections())await db.recursiveDelete(c);
 await set('retentionSettings/policy',{version:1,mode:'enabled',legacyStartedAt:new Date(initialNow),mainCommit:'preview-only'});
 await set('systemAccess/administrators',{members:[{uid:'admin',email:users.admin.email}]});
 for(const year of ['68','69'])await set('staffProfiles/head'+year+'@example.com',{email:users['head'+year].email,...derive([{name:'เหรัญญิก',code:`SGCU${year}.10.00.01-001`,academicYear:'25'+year,allowedPages:[]}])});
 for(const [uid,expiry] of [['member',initialNow+10*DAY],['expired',initialNow-24*DAY],['overdue',initialNow-40*DAY]]){
  const p={name:'ผู้ช่วยเหรัญญิก',code:'SGCU68.10.01.04-'+({member:'001',expired:'002',overdue:'003'}[uid]),academicYear:'2568',sourceApplicationId:uid,allowedPages:['borrow-assets-staff'],retentionStartedAt:new Date('2024-01-01'),retentionExpiresAt:new Date(expiry)};
  await set('staffProfiles/'+uid+'@example.com',{email:uid+'@example.com',...derive([p])});
  await set('staffApplications/'+uid,{status:'approved',applicantEmail:uid+'@example.com',approvedPosition:p.name,approvedPositionCode:p.code,createdAt:new Date('2024-01-01')});
  await set('userProfiles/'+uid,{email:uid+'@example.com',displayName:'บัญชีทั่วไป (จำลอง)'});
  if(uid!=='overdue')await processStaff(db,db.doc('staffProfiles/'+uid+'@example.com'),{now});
 }
 await set('borrowAssetRequests/borrow-due',{status:'returned',closedAt:new Date('2025-01-01'),requesterEmail:'member@example.com'});
 await set('borrowAssetRequests/borrow-held',{status:'returned',closedAt:new Date('2025-01-01'),retentionHold:true});
 await set('borrowAssetRequests/borrow-open',{status:'received',createdAt:new Date('2024-01-01')});
 await set('meetingRoomBookings/meeting-due',{status:'approved',date:'2025-01-01',endTime:'12:00'});
 await set('budgetApprovalRequests/budget-open',{status:'approved',createdAt:new Date('2024-01-01')});
 await set('budgetApprovalRequests/budget-due',{status:'approved',closedAt:new Date('2024-01-01')});
 await set('budgetMeetingPolls/poll-due',{status:'closed',closedAt:new Date('2024-01-01')});
 await set('budgetMeetingPolls/poll-due/ballots/demo-org',{vote:'yes'});
 await set('retentionSettings/policy',{version:1,mode:'preview',legacyStartedAt:new Date(initialNow),mainCommit:'preview-only'});
}
const extract=(s,id)=>{const match=s.match(new RegExp('<section id="'+id+'"[\\s\\S]*?</section>'));if(!match)throw Error('Missing preview section '+id);return match[0];};
const [work,admin]=await Promise.all([readFile('web/partials/account-work.html','utf8'),readFile('web/partials/retention-admin-staff.html','utf8')]);
const noticePages=`<div class="page-view" data-page="login" hidden><h1>ข้อมูลบัญชี</h1><p>ดูและแก้ไขข้อมูลส่วนตัวของคุณ</p></div><div class="page-view" data-page="staff-approval" hidden><h1>สตาฟและคำขอ</h1><div id="previewRenewalQueue"></div></div>`;
const nav=`<nav class="preview-nav" aria-label="หน้าที่ทดสอบ"><a href="#account-work" aria-current="page">งานและคำขอ</a><a href="#login">ข้อมูลบัญชี</a><a href="#staff-approval">สตาฟและคำขอ</a></nav>`;
const html=`<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ทดสอบการเก็บรักษาข้อมูล · SGCU</title>
<link rel="stylesheet" href="/css/pages/account-work.css"><style>body{font:16px/1.65 system-ui,sans-serif;background:#f5f6fa;color:#172033;margin:0}main{max-width:1080px;margin:32px auto;padding:0 22px}h1{font-size:28px}h2{font-size:21px}.panel,.lab{background:#fff;border:1px solid #dde2ec;border-radius:14px;padding:24px;margin:20px 0}.lab{border-top:5px solid #bb3564}.tag{color:#9a2451;font-weight:700}.panel-caption,small{color:#556174}button,select,input{font:inherit;padding:9px 13px;margin:5px 4px 5px 0;border:1px solid #ccd2dd;border-radius:8px;background:white;color:inherit}button{cursor:pointer}button:disabled{opacity:.5;cursor:default}.btn-primary{background:#a82d59;border-color:#a82d59;color:#fff}label{display:inline-block;margin:8px 8px 0 0}form{border-top:1px solid #e5e7eb;margin-top:20px;padding-top:16px}li{margin:14px 0;overflow-wrap:anywhere}ul,ol{padding-left:24px}[hidden]{display:none!important}code{background:#f3f4f8;padding:2px 5px}a{color:#96264e}</style>
<main><span class="tag">พื้นที่ทดสอบ · ข้อมูลจำลองเท่านั้น</span><h1>การเก็บรักษาข้อมูลและต่ออายุสตาฟ</h1><p>ใช้หน้าควบคุมและตรรกะระบบจริงกับฐานข้อมูลจำลอง บทบาทเข้าสู่ระบบเป็นการจำลอง ไม่มีการเชื่อมข้อมูลใช้งานจริง</p>
<div class="lab"><label for="lab-role">ทดสอบในบทบาท</label><select id="lab-role"><option value="admin">แอดมิน</option><option value="member">สตาฟปี 2568 — ใกล้หมดอายุ</option><option value="expired">สตาฟปี 2568 — ผ่อนผันก่อนลบ</option><option value="head68">เหรัญญิกปี 2568</option><option value="head69">เหรัญญิกปี 2569 (ต่างปี)</option></select>
<button id="lab-run">รันงานตามเวลาตอนนี้</button><button id="lab-advance">เลื่อนเวลา 7 วัน</button><button id="lab-reset">เริ่มข้อมูลจำลองใหม่</button><p id="lab-status" role="status"></p>
<details><summary>แนวทางลองทดสอบ</summary><ol><li>เลือกสตาฟปี 2568 แล้วกดขอต่ออายุ จากนั้นสลับเป็นเหรัญญิกปี 2568 เพื่ออนุมัติ</li><li>สลับเป็นเหรัญญิกปี 2569 จะไม่เห็นรายการอนุมัติของสตาฟปี 2568</li><li>แอดมินดูรายการยืม: <code>borrow-due</code> เข้าเกณฑ์ลบ, <code>borrow-held</code> พักลบ, <code>borrow-open</code> ยังไม่คืน</li><li>รันงานในโหมดตรวจสอบก่อน จากนั้นเปิดลบอัตโนมัติ แล้วกดรันงานอีกครั้งเพื่อดูประวัติการลบข้อมูลจำลอง</li><li>ทดลองปิดเรื่องคำของบประมาณ <code>budget-open</code> และดูวันครบกำหนดใหม่</li><li>กดเริ่มข้อมูลจำลองใหม่ได้ทุกเมื่อ ไม่มีการส่งอีเมลหรือ push จริง</li></ol></details></div>
${nav}${noticePages}<div id="retentionDialogSlot" hidden>${extract(work,'retentionNotices')}</div><div class="page-view active" data-page="retention-admin-staff">${extract(admin,'retentionAdmin')}</div>
</main><script src="/lab.js"></script><script src="/retention.js"></script><script>window.labRefresh();</script></html>`;
const builtIndex=await readFile('dist/index.html','utf8');
const styleLinks=[...builtIndex.matchAll(/<link[^>]+rel="stylesheet"[^>]*>/g)].map(m=>m[0]).join('\n');
const workHtml=`<!doctype html><html lang="th" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>งานและคำขอ · ทดสอบการต่ออายุ</title>${styleLinks}<link rel="stylesheet" href="/preview.css"></head><body>
<header class="preview-header"><div class="preview-header-inner"><div class="preview-brand"><span class="preview-monogram" aria-hidden="true">SG</span><div><strong>SGCU</strong><span>งานและคำขอ</span></div><span class="preview-label">พื้นที่ทดสอบ</span></div><div class="preview-actions"><button id="ux-theme" type="button" class="btn-ghost" aria-pressed="false">โหมดมืด</button><button id="lab-reset" type="button" class="btn-ghost">เริ่มข้อมูลใหม่</button></div></div></header>
<section class="preview-controls" aria-label="เลือกมุมมองทดสอบ"><div class="preview-role"><label for="lab-role">ลองใช้งานในมุมมอง</label><select id="lab-role"><option value="member">สตาฟปี 2568 · ใกล้หมดอายุ</option><option value="expired">สตาฟปี 2568 · หมดอายุแล้ว</option><option value="head68">เหรัญญิกปี 2568</option><option value="head69">เหรัญญิกปี 2569 · ต่างปี</option><option value="admin">แอดมิน</option></select></div><p id="preview-role-hint">กดรายการต่ออายุเพื่อดูรายละเอียดและส่งคำขอ</p><span class="preview-data-label">ข้อมูลจำลอง</span><button id="lab-run" hidden>รันงาน</button><button id="lab-advance" hidden>เลื่อนเวลา</button></section>
${nav}<main class="main">${noticePages}${work.replace('class="page-view work-preview"','class="page-view work-preview active"')}</main><footer class="preview-footer"><span>พื้นที่นี้ใช้ข้อมูลจำลองสำหรับลองหน้าจอ</span><span id="lab-status" role="status"></span></footer>
<script src="/lab.js"></script><script src="/retention.js"></script><script src="/work.js"></script><script>document.getElementById('ux-theme').onclick=event=>{const dark=document.documentElement.dataset.theme!=='dark';document.documentElement.dataset.theme=dark?'dark':'light';event.currentTarget.textContent=dark?'โหมดสว่าง':'โหมดมืด';event.currentTarget.setAttribute('aria-pressed',String(dark));};document.getElementById('lab-role').dispatchEvent(new Event('change'));</script></body></html>`;
const client=`const nativeFetch=window.fetch.bind(window);let role='admin';
window.sgcuWorkAllowedServices=['staff','borrow'];
window.sgcuWorkHistory={defaults:()=>({service:'all',status:'all',year:'2569'}),currentYear:()=>2569,configure:async()=>{},loadMore:async()=>{}};
window.sgcuWorkShell={render(mode,role){const toggle=document.querySelector('#work-panel .page-switch');if(!toggle)return;toggle.hidden=role==='user';toggle.dataset.mode=mode;toggle.querySelectorAll('[data-staff-mode]').forEach(b=>{b.classList.toggle('is-active',b.dataset.staffMode===mode);b.setAttribute('aria-pressed',String(b.dataset.staffMode===mode));});}};
window.sgcuAuth={auth:{app:{options:{projectId:'demo-retention-preview'}},currentUser:null}};
window.sgcuSystemAdminAccess={isAdmin:()=>role==='admin'};
window.fetch=(url,options)=>nativeFetch(String(url).endsWith('.cloudfunctions.net/retention')?'/api/retention':url,options);
window.sgcuTourNavigation={setMode(){},async navigate(page){if(!document.querySelector('.page-view[data-page="'+page+'"]')){location.href='/work';return;}document.querySelectorAll('.preview-nav a').forEach(link=>{if(link.hash==='#'+page)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');});document.querySelectorAll('.page-view').forEach(el=>{el.hidden=el.dataset.page!==page;el.classList.toggle('active',!el.hidden);});window.dispatchEvent(new CustomEvent('sgcu:page-active',{detail:{page}}));}};
document.addEventListener('click',event=>{const link=event.target.closest('nav a');if(link){event.preventDefault();window.sgcuTourNavigation.navigate(link.hash.slice(1));}});
window.addEventListener('sgcu:retention-review-updated',()=>{
 const queue=document.getElementById('previewRenewalQueue');if(!queue)return;queue.replaceChildren();
 for(const item of window.sgcuRetentionReview.rows){const button=document.createElement('button');button.className='btn-ghost';button.textContent='ต่ออายุสิทธิ์ · '+item.email;button.onclick=()=>window.sgcuRetentionReview.open(item.id);queue.append(button);}
});
window.labRefresh=async()=>{
 const status=await (await nativeFetch('/api/state')).json();document.getElementById('lab-status').textContent='วันที่จำลอง '+new Date(status.now).toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok'});
 const hint=document.getElementById('preview-role-hint');if(hint)hint.textContent=({member:'กดรายการต่ออายุเพื่อดูรายละเอียดและส่งคำขอ',expired:'ลองขอต่ออายุสิทธิ์ที่หมดอายุแล้ว ก่อนถึงกำหนดลบข้อมูลสตาฟ',head68:'พิจารณาคำขอต่ออายุของสตาฟปี 2568',head69:'มุมมองต่างปี จะไม่เห็นคำขออนุมัติของสตาฟปี 2568',admin:'พิจารณาคำขอต่ออายุได้ทุกปี'})[role];
 window.sgcuAuth.auth.currentUser={uid:role,email:role+'@example.com',getIdToken:async()=>role};
 const workStatus=document.getElementById('live-work-status');if(workStatus)workStatus.textContent='';
 window.sgcuWork?.setLiveState([{id:'preview-borrow',service:'borrow',mode:'normal',title:'ยืมอุปกรณ์สำหรับกิจกรรม',org:'กิจกรรมตัวอย่าง',next:'รอเจ้าหน้าที่พิจารณาคำขอ',status:'รออนุมัติ',bucket:'waiting',due:null,deadline:'',steps:[]}],['admin','head68','head69'].includes(role));
 window.dispatchEvent(new CustomEvent('sgcu:auth-state',{detail:{isAuthenticated:true}}));
 window.dispatchEvent(new CustomEvent('sgcu:staff-auth-updated'));
 window.dispatchEvent(new CustomEvent('sgcu:page-active',{detail:{page:document.querySelector('.page-view.active')?.dataset.page}}));
};
document.getElementById('lab-role').onchange=async e=>{role=e.target.value;await labRefresh();window.sgcuWork?.setMode(['admin','head68','head69'].includes(role)?'staff':'normal');};
for(const [id,action] of [['lab-run','run'],['lab-advance','advance'],['lab-reset','reset']])document.getElementById(id).onclick=async()=>{
 if(action==='reset'&&!confirm('เริ่มข้อมูลจำลองใหม่ทั้งหมด?'))return;
 const buttons=[...document.querySelectorAll('.lab button, .preview-actions button, #lab-role')];buttons.forEach(b=>b.disabled=true);
 try{const response=await nativeFetch('/api/lab',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action})});const data=await response.json();if(!response.ok)throw Error(data.error);await labRefresh();if(action==='run')document.getElementById('lab-status').textContent+=' · ตรวจ '+(data.scanned||0)+' รายการ / ลบ '+(data.deleted||0)+' / เข้าเกณฑ์ '+(data.candidates||0);}
 catch(error){document.getElementById('lab-status').textContent=error.message;}finally{buttons.forEach(b=>b.disabled=false);}
};`;
await reset();
let queue=Promise.resolve();
const server=http.createServer((req,res)=>{
 const handle=async()=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'");
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host))throw Object.assign(Error('Local host only'),{status:403});
  const json=value=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(value));};
  if(req.method==='GET'&&req.url==='/preview.css'){res.setHeader('Content-Type','text/css; charset=utf-8');return res.end(await readFile('tools/retention/preview.css'));}
  if(req.method==='GET'&&req.url==='/work'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(workHtml);}
  if(req.method==='GET'&&/^\/(css|img|THSarabunNew)\//.test(req.url)){const pathname=new URL(req.url,'http://localhost').pathname;const target=path.resolve('dist','.'+decodeURIComponent(pathname));if(!target.startsWith(path.resolve('dist')+path.sep))throw Error('Invalid path');res.setHeader('Content-Type',({'.css':'text/css','.woff2':'font/woff2','.ttf':'font/ttf','.svg':'image/svg+xml','.png':'image/png'})[path.extname(target)]||'application/octet-stream');return res.end(await readFile(target));}
  if(req.method==='GET'&&req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html);}
  if(req.method==='GET'&&req.url==='/lab.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');return res.end(client);}
  if(req.method==='GET'&&req.url==='/work.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');return res.end(await readFile('web/js/features/account-work/app.account-work.js','utf8'));}
  if(req.method==='GET'&&req.url==='/retention.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');return res.end(await readFile('web/js/features/staff/app.retention.js','utf8'));}
  if(req.method==='GET'&&req.url==='/api/state')return json({now,accounts:(await db.collection('userProfiles').get()).size});
  if(req.method!=='POST'){res.statusCode=404;return res.end('Not found');}
  if(req.headers.origin&&!['http://127.0.0.1:'+port,'http://localhost:'+port].includes(req.headers.origin))throw Object.assign(Error('Local requests only'),{status:403});
  if(!req.headers['content-type']?.startsWith('application/json'))throw Object.assign(Error('JSON required'),{status:400});
  let body='';for await(const chunk of req){body+=chunk;if(body.length>16000)throw Object.assign(Error('Request too large'),{status:413});}const input=JSON.parse(body);
  if(req.url==='/api/retention')return json(await manageRetention(req.headers.authorization,input,{auth,db,now:()=>now}));
  if(req.url==='/api/lab'){
   if(input.action==='reset'){await reset();return json({ok:true});}
   if(input.action==='advance'){now+=7*DAY;return json({ok:true});}
   if(input.action==='run')return json(await sweepRetention({db,now,limit:100}));
  }
  throw Object.assign(Error('Unknown route'),{status:404});
 };
 const task=queue.then(handle);queue=task.catch(error=>{res.statusCode=error.status||500;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error:error.message}));});
});
server.listen(port,'127.0.0.1',()=>console.log('Retention test link: http://127.0.0.1:'+port));
