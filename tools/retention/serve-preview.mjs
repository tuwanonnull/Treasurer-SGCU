import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {manageRetention,processStaff,sweepRetention} from '../../functions/retention-service.js';
import {derive} from '../../functions/staff-year-mutations.js';
import {DAY} from '../../functions/retention-policy.js';
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Local emulator required. Never connect this preview to production.');
const project='demo-retention-preview',db=getFirestore(initializeApp({projectId:project})),port=4286;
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
const [work,admin]=await Promise.all([readFile('web/partials/account-work.html','utf8'),readFile('web/partials/system-admin-staff.html','utf8')]);
const html=`<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ทดสอบการเก็บรักษาข้อมูล · SGCU</title>
<style>body{font:16px/1.65 system-ui,sans-serif;background:#f5f6fa;color:#172033;margin:0}main{max-width:1080px;margin:32px auto;padding:0 22px}h1{font-size:28px}h2{font-size:21px}.panel,.lab{background:#fff;border:1px solid #dde2ec;border-radius:14px;padding:24px;margin:20px 0}.lab{border-top:5px solid #bb3564}.tag{color:#9a2451;font-weight:700}.panel-caption,small{color:#556174}button,select,input{font:inherit;padding:9px 13px;margin:5px 4px 5px 0;border:1px solid #ccd2dd;border-radius:8px;background:white;color:inherit}button{cursor:pointer}button:disabled{opacity:.5;cursor:default}.btn-primary{background:#a82d59;border-color:#a82d59;color:#fff}label{display:inline-block;margin:8px 8px 0 0}form{border-top:1px solid #e5e7eb;margin-top:20px;padding-top:16px}li{margin:14px 0;overflow-wrap:anywhere}ul,ol{padding-left:24px}[hidden]{display:none!important}code{background:#f3f4f8;padding:2px 5px}a{color:#96264e}</style>
<main><span class="tag">พื้นที่ทดสอบ · ข้อมูลจำลองเท่านั้น</span><h1>การเก็บรักษาข้อมูลและต่ออายุสตาฟ</h1><p>ใช้หน้าควบคุมและตรรกะระบบจริงกับฐานข้อมูลจำลอง บทบาทเข้าสู่ระบบเป็นการจำลอง ไม่มีการเชื่อมข้อมูลใช้งานจริง</p>
<div class="lab"><label for="lab-role">ทดสอบในบทบาท</label><select id="lab-role"><option value="admin">แอดมิน</option><option value="member">สตาฟปี 2568 — ใกล้หมดอายุ</option><option value="expired">สตาฟปี 2568 — ผ่อนผันก่อนลบ</option><option value="head68">เหรัญญิกปี 2568</option><option value="head69">เหรัญญิกปี 2569 (ต่างปี)</option></select>
<button id="lab-run">รันงานตามเวลาตอนนี้</button><button id="lab-advance">เลื่อนเวลา 7 วัน</button><button id="lab-reset">เริ่มข้อมูลจำลองใหม่</button><p id="lab-status" role="status"></p>
<details><summary>แนวทางลองทดสอบ</summary><ol><li>เลือกสตาฟปี 2568 แล้วกดขอต่ออายุ จากนั้นสลับเป็นเหรัญญิกปี 2568 เพื่ออนุมัติ</li><li>สลับเป็นเหรัญญิกปี 2569 จะไม่เห็นรายการอนุมัติของสตาฟปี 2568</li><li>แอดมินดูรายการยืม: <code>borrow-due</code> เข้าเกณฑ์ลบ, <code>borrow-held</code> พักลบ, <code>borrow-open</code> ยังไม่คืน</li><li>รันงานในโหมดตรวจสอบก่อน จากนั้นเปิดลบอัตโนมัติ แล้วกดรันงานอีกครั้งเพื่อดูประวัติการลบข้อมูลจำลอง</li><li>ทดลองปิดเรื่องคำของบประมาณ <code>budget-open</code> และดูวันครบกำหนดใหม่</li><li>กดเริ่มข้อมูลจำลองใหม่ได้ทุกเมื่อ ไม่มีการส่งอีเมลหรือ push จริง</li></ol></details></div>
<div class="page-view active" data-page="account-work">${extract(work,'retentionNotices')}</div><div class="page-view active" data-page="system-admin-staff">${extract(admin,'retentionAdmin')}</div>
</main><script src="/lab.js"></script><script src="/retention.js"></script><script>window.labRefresh();</script></html>`;
const client=`const nativeFetch=window.fetch.bind(window);let role='admin';
window.sgcuAuth={auth:{app:{options:{projectId:'demo-retention-preview'}},currentUser:null}};
window.sgcuSystemAdminAccess={isAdmin:()=>role==='admin'};
window.fetch=(url,options)=>nativeFetch(String(url).endsWith('.cloudfunctions.net/retention')?'/api/retention':url,options);
window.labRefresh=async()=>{
 const status=await (await nativeFetch('/api/state')).json();document.getElementById('lab-status').textContent='เวลาจำลอง: '+new Date(status.now).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'})+' · บัญชีทั่วไปยังอยู่ '+status.accounts+' บัญชี';
 window.sgcuAuth.auth.currentUser={uid:role,email:role+'@example.com',getIdToken:async()=>role};
 window.dispatchEvent(new CustomEvent('sgcu:auth-state',{detail:{isAuthenticated:true}}));
 window.dispatchEvent(new CustomEvent('sgcu:staff-auth-updated'));
 window.dispatchEvent(new CustomEvent('sgcu:page-active',{detail:{page:'account-work'}}));
 window.dispatchEvent(new CustomEvent('sgcu:page-active',{detail:{page:'system-admin-staff'}}));
};
document.getElementById('lab-role').onchange=e=>{role=e.target.value;labRefresh();};
for(const [id,action] of [['lab-run','run'],['lab-advance','advance'],['lab-reset','reset']])document.getElementById(id).onclick=async()=>{
 if(action==='reset'&&!confirm('เริ่มข้อมูลจำลองใหม่ทั้งหมด?'))return;
 const buttons=[...document.querySelectorAll('.lab button')];buttons.forEach(b=>b.disabled=true);
 try{const response=await nativeFetch('/api/lab',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action})});const data=await response.json();if(!response.ok)throw Error(data.error);await labRefresh();if(action==='run')document.getElementById('lab-status').textContent+=' · ตรวจ '+(data.scanned||0)+' รายการ / ลบ '+(data.deleted||0)+' / เข้าเกณฑ์ '+(data.candidates||0);}
 catch(error){document.getElementById('lab-status').textContent=error.message;}finally{buttons.forEach(b=>b.disabled=false);}
};`;
await reset();
let queue=Promise.resolve();
const server=http.createServer((req,res)=>{
 const handle=async()=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'");
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host))throw Object.assign(Error('Local host only'),{status:403});
  const json=value=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(value));};
  if(req.method==='GET'&&req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html);}
  if(req.method==='GET'&&req.url==='/lab.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');return res.end(client);}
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
