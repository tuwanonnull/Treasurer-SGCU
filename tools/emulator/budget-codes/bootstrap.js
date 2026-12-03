import {initializeApp} from '/vendor/firebase-app.js';
import {getAuth,connectAuthEmulator,signInWithEmailAndPassword,setPersistence,browserSessionPersistence} from '/vendor/firebase-auth.js';
import * as f from '/vendor/firebase-firestore.js';
if(!['127.0.0.1','localhost'].includes(location.hostname)||location.port!=='4193')throw Error('Local emulator only');
// This shell is test-only. Render before signing in so controls have a stable
// layout while the local emulator and copied dataset load.
const testTheme = document.createElement('link');
testTheme.rel = 'stylesheet';
testTheme.href = '/css/components/theme-preview.css';
const testThemeReady = new Promise((resolve, reject) => { testTheme.onload = resolve; testTheme.onerror = () => reject(new Error('Cannot load app theme')); });
document.head.append(testTheme);
const testFonts=document.createElement('link');
testFonts.rel='stylesheet';
testFonts.href='/css/components/table-preview-fonts.css';
const testFontsReady=new Promise((resolve,reject)=>{testFonts.onload=resolve;testFonts.onerror=()=>reject(new Error('Cannot load local test fonts'));});
document.head.append(testFonts);
const testStyle=document.createElement('style');
testStyle.textContent=`
  :root { --text-xs:12px; --text-sm:13px; --text-md:14px; --text-title:22px; }
  body { display:block; margin:0; background:#faf8fa; color:#25232b; font-family:'Kanit',sans-serif; font-size:14px; font-weight:400; line-height:1.6; }
  button,input,select,textarea { font-family:inherit; }
  .page-view[data-page=budget-approval-staff] :is(.page-title,.panel-title,h3) { font-weight:600; }
  .local-tools { box-sizing:border-box; width:calc(100% - 64px); max-width:1200px; margin:24px auto 20px; padding:0; background:none; color:#25232b; display:block; font-size:14px; }
  .test-topline,.test-heading,.test-footer,.test-fault-title { display:flex; align-items:center; justify-content:space-between; gap:16px; }
  .test-topline { margin-bottom:16px; }
  .test-brand { font-size:12px; font-weight:600; letter-spacing:.06em; color:#766a76; }
  .test-brand b { color:#b5236b; margin-right:8px; }
  .test-environment { display:inline-flex; align-items:center; gap:7px; color:#23715a; background:#eaf5ef; border:1px solid #cfe6d8; padding:5px 10px; border-radius:999px; font-size:12px; white-space:nowrap; }
  .test-environment::before { content:''; width:6px; height:6px; background:#36906b; border-radius:50%; }
  .test-heading { align-items:flex-start; margin-bottom:18px; }
  .local-tools h1 { font-size:26px; line-height:1.5; letter-spacing:normal; margin:0 0 7px; font-weight:600; }
  .test-subtitle { margin:0; color:#776d78; font-size:14px; line-height:1.7; }
  .local-tools .test-jump { display:inline-flex; justify-content:center; align-items:center; gap:12px; flex-shrink:0; padding:11px 18px; border:1px solid #bd286e; border-radius:12px; color:white; background:#bd286e; text-decoration:none; font-size:14px; font-weight:500; }
  .local-tools .test-jump:hover { background:#a91e5f; }
  .test-datasets { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; }
  .local-tools .test-dataset { font:inherit; cursor:pointer; display:flex; flex-direction:column; align-items:stretch; text-align:left; padding:16px; border:1px solid #e6dfe5; border-radius:16px; background:#fff; color:#302a33; min-width:0; box-shadow:0 2px 3px #30203003; transition:border-color .15s,background .15s; }
  .local-tools .test-dataset:hover { border-color:#c88ba8; background:#fffafd; }
  .local-tools .test-dataset[aria-pressed=true] { border-color:#cb4b88; background:#fff5fa; box-shadow:0 0 0 1px #cb4b881a; }
  .test-card-top { display:flex; justify-content:space-between; align-items:center; min-height:22px; margin-bottom:8px; }
  .test-card-index { font-size:12px; color:#96828f; font-variant-numeric:tabular-nums; }
  .test-selected { font-size:12px; color:#aa2667; background:#fbe3ef; padding:2px 8px; border-radius:6px; visibility:hidden; }
  [aria-pressed=true] .test-selected { visibility:visible; }
  .test-card-name { font-weight:600; font-size:16px; margin-bottom:5px; }
  .test-card-description { color:#817380; font-size:13px; line-height:1.65; }
  .test-footer { flex-wrap:wrap; padding:14px 2px; color:#7b707c; font-size:12px; }
  #localMeta { color:#6f5f6b; }
  .test-account { display:flex; align-items:center; gap:8px; }
  .test-avatar { display:grid; place-items:center; width:25px; height:25px; border:1px solid #e5d8e1; background:#fff; border-radius:50%; color:#a32765; font-weight:600; }
  .test-faults { border:1px solid #e6dfe5; border-radius:14px; background:#fff; }
  .test-faults>summary { padding:14px 18px; cursor:pointer; color:#554451; font-size:13px; }
  .test-faults>summary::marker { color:#a990a0; }
  .test-faults>summary span { margin-left:6px; color:#92838f; font-size:12px; }
  .test-fault-grid { display:grid; grid-template-columns:1fr 1fr; gap:14px; padding:0 18px 18px; }
  .test-fault-option { padding:14px; background:#faf8fa; border:1px solid #eee8ed; border-radius:10px; }
  .test-fault-option p { margin:8px 0 0; color:#857683; font-size:12px; line-height:1.6; }
  .test-fault-title { font-size:13px; gap:12px; }
  .test-fault-title input[type=checkbox] { width:18px; height:18px; accent-color:#bd286e; flex-shrink:0; }
  .local-tools input[type=number] { box-sizing:border-box; width:85px; min-height:36px; border:1px solid #ddcfd9; border-radius:8px; padding:6px 9px; background:#fff; font:inherit; font-size:12px; color:#44323f; }
  .test-support { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; padding:14px 2px 0; font-size:12px; color:#94838e; }
  .local-tools .test-account-link { color:#97416d; text-decoration:none; font-weight:500; }
  .local-tools .test-account-link:hover { text-decoration:underline; }
  .local-tools :is(button,a,input,summary):focus-visible { outline:3px solid #c64a8a66; outline-offset:3px; }
  .local-tools button:disabled { opacity:.55; cursor:wait; }
  .page-view.active { display:block; }
  .page-view[data-page=budget-approval-staff] { width:calc(100% - 64px); max-width:1200px; margin:0 auto 40px; min-width:0; }
  .page-view[data-page=budget-approval-staff]>.page { padding:24px 0 0; border-top:1px solid #e8e0e6; }
  #budgetRunProjectCodeBtn { scroll-margin-top:28px; }
  @media(max-width:720px) {
    .local-tools,.page-view[data-page=budget-approval-staff] { width:calc(100% - 32px); }
    .local-tools { margin-top:16px; }
    .local-tools h1 { font-size:23px; }
    .test-heading { flex-direction:column; gap:14px; }
    .local-tools .test-jump { align-self:stretch; }
    .test-datasets { grid-template-columns:1fr; gap:9px; }
    .local-tools .test-dataset { padding:12px 14px; }
    .test-card-description { font-size:12px; }
    .test-card-top { margin-bottom:5px; }
    .test-card-name { font-size:15px; }
    .test-fault-grid { grid-template-columns:1fr; }
    .test-footer { gap:8px; }
    .test-topline { gap:8px; }
    .test-brand { font-size:12px; }
    .test-environment { font-size:12px; padding:4px 8px; }
    .test-faults>summary span { display:block; margin-top:4px; }
  }
  html[data-theme=dark] body { background:#181818; color:#f2f2f2; }
  html[data-theme=dark] .local-tools { color:#f2f2f2; }
  html[data-theme=dark] .local-tools .test-dataset { background:#222; color:#f2f2f2; border-color:#444; }
  html[data-theme=dark] .local-tools .test-dataset[aria-pressed=true] { background:#382533; border-color:#c56b9a; }
  html[data-theme=dark] :is(.test-subtitle,.test-brand,.test-card-description,#localMeta,.test-footer,.test-support) { color:#bfb4bf; }
  html[data-theme=dark] .test-faults { background:#222; color:#f2f2f2; border-color:#444; }
  html[data-theme=dark] .test-faults>summary { color:#e4d9e3; }
  html[data-theme=dark] .test-fault-option { background:#2c2c2c; border-color:#444; }
  html[data-theme=dark] :is(.test-fault-option p,.test-faults>summary span,.test-card-index) { color:#c4b9c4; }
  html[data-theme=dark] .local-tools input[type=number] { background:#333; color:#f2f2f2; border-color:#665461; color-scheme:dark; }
  html[data-theme=dark] :is(.test-selected,.test-avatar) { background:#452b3b; color:#f9a8d4; border-color:#80516b; }
  html[data-theme=dark] .test-environment { background:#20392e; color:#a5e8c3; border-color:#365b49; }
  html[data-theme=dark] .local-tools :is(.test-account-link,.test-brand b) { color:#f9a8d4; }
  html[data-theme=dark] .page-view[data-page=budget-approval-staff]>.page { border-color:#404040; }
  .test-topline { flex-wrap:wrap; }
  @media(prefers-reduced-motion:reduce) { .local-tools .test-dataset { transition:none; } }
`;
document.head.append(testStyle);
const testToolbar=document.querySelector('.local-tools');
testToolbar.setAttribute('aria-label','ควบคุมชุดทดสอบ');
testToolbar.innerHTML=`
  <div class="test-topline"><span class="test-brand"><b>SGCU</b> / พื้นที่ทดลอง</span><span class="test-environment">แยกจากระบบจริง</span><button id="localThemeToggle" type="button" class="btn-ghost" aria-pressed="false">ดาร์กโหมด</button></div>
  <div class="test-heading"><div><h1>ทดสอบรหัสโครงการ</h1><p class="test-subtitle">เลือกชุดข้อมูล ตรวจพรีวิว แล้วลองรันรหัสได้ที่นี่</p></div><a class="test-jump" href="#budgetRunProjectCodeBtn">ไปที่การรันรหัส <span aria-hidden="true">↗</span></a></div>
  <div class="test-datasets" role="group" aria-label="เลือกและรีเซ็ตชุดข้อมูล">
    <button class="test-dataset" type="button" data-reset="baseline" aria-pressed="false" disabled><span class="test-card-top"><span class="test-card-index">01 / ชุดตั้งต้น</span><span class="test-selected">ใช้งานอยู่</span></span><span class="test-card-name">สำเนาข้อมูลจริง</span><span class="test-card-description">ลองกดซ้ำ เพื่อตรวจว่ารหัสเดิมคงอยู่</span></button>
    <button class="test-dataset" type="button" data-reset="candidates" aria-pressed="false" disabled><span class="test-card-top"><span class="test-card-index">02 / รันรหัสใหม่</span><span class="test-selected">ใช้งานอยู่</span></span><span class="test-card-name">เพิ่มรายการทดลอง 12 รายการ</span><span class="test-card-description">ตรวจพรีวิวและเติมรหัสให้รายการใหม่</span></button>
    <button class="test-dataset" type="button" data-reset="large" aria-pressed="false" disabled><span class="test-card-top"><span class="test-card-index">03 / ข้อมูลจำนวนมาก</span><span class="test-selected">ใช้งานอยู่</span></span><span class="test-card-name">มากกว่า 1,000 รายการ</span><span class="test-card-description">ตรวจรายการที่อยู่นอกตารางแสดงผล</span></button>
  </div>
  <div class="test-footer"><span id="localMeta" aria-live="polite">กำลังโหลดชุดข้อมูล…</span><span class="test-account"><span id="localAvatar" class="test-avatar" aria-hidden="true">A</span><span id="localAccount">กำลังเชื่อมต่อ…</span></span></div>
  <details id="localFaultControls" class="test-faults"><summary>จำลองกรณีผิดพลาด <span>ทดสอบการหยุดและทำต่อ</span></summary><div class="test-fault-grid">
    <div class="test-fault-option"><label class="test-fault-title" for="localSourceError">โหลดรหัสเดิมไม่สำเร็จ <input type="checkbox" id="localSourceError"></label><p>ระบบควรหยุดก่อนบันทึก เมื่ออ่านข้อมูลสถานะโครงการไม่ได้</p></div>
    <div class="test-fault-option"><label class="test-fault-title" for="localFailAfter">หยุดหลังบันทึกสำเร็จ <input id="localFailAfter" type="number" min="0" step="1" placeholder="ไม่หยุด" aria-describedby="localFailHelp"></label><p id="localFailHelp">ใส่จำนวนรายการ เช่น 3 แล้วล้างช่องนี้เมื่อต้องการทำต่อ</p></div>
  </div></details>
  <div class="test-support"><span>เลือกการ์ดเพื่อรีเซ็ตเฉพาะข้อมูลทดลอง</span><a class="test-account-link" href="/?actor=b#budget-approval-staff" target="_blank" rel="noopener">เปิดบัญชี B เพื่อทดสอบพร้อมกัน ↗</a></div>
`;
const themeToggle = document.getElementById('localThemeToggle');
const applyTestTheme = (dark) => {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeToggle.setAttribute('aria-pressed', String(dark));
  themeToggle.textContent = dark ? 'ใช้โหมดสว่าง' : 'ลองดาร์กโหมด';
  localStorage.setItem('budget-test-theme', dark ? 'dark' : 'light');
  Object.values(window.Chart?.instances || {}).forEach(chart => chart.update('none'));
};
await loadScript('/js/core/app.theme.js');
window.registerThemeChartPlugin?.();
applyTestTheme(localStorage.getItem('budget-test-theme') === 'dark');
themeToggle.onclick = () => applyTestTheme(document.documentElement.dataset.theme !== 'dark');
await Promise.all([testFontsReady, testThemeReady]);
await Promise.all([400,500,600].map(weight=>document.fonts.load(`${weight} 16px Kanit`,'ทดสอบรหัสโครงการ')));
const app=initializeApp({apiKey:'local-budget-codes',projectId:'demo-budget-codes',authDomain:'localhost'});
const auth=getAuth(app),db=f.getFirestore(app);
connectAuthEmulator(auth,'http://127.0.0.1:9193',{disableWarnings:true});
f.connectFirestoreEmulator(db,'127.0.0.1',8193);
const actor=new URLSearchParams(location.search).get('actor')==='b'?'b':'a';
await setPersistence(auth,browserSessionPersistence);
await signInWithEmailAndPassword(auth,`budget-${actor}@chula.ac.th`,'Local-budget-test-123!');
window.sgcuAuth={auth};
window.__budgetTest={failAfter:null,committed:0,sourceError:false,ready:false};
window.sgcuFirestore={...f,db,runTransaction:async(...args)=>{
  const state=window.__budgetTest;
  if(state.failAfter!==null&&state.committed>=state.failAfter)throw Object.assign(new Error('จำลองการเชื่อมต่อขัดข้องในชุดทดสอบ'),{code:'unavailable'});
  const result=await f.runTransaction(...args);
  if(result?.status==='assigned')state.committed++;
  return result;
}};
window.orgFilters=[];
window.loadOrgFilters=async()=>{
  const snapshot=await f.getDocsFromServer(f.collection(db,'organizationCatalog'));
  window.orgFilters=snapshot.docs.map(doc=>normalizeOrganizationCatalogDoc(doc)).filter(Boolean);
};
window.sgcuVendorLoader={ensureChart:async()=>{},ensurePapa:async()=>{}};
window.sgcuAuditLog={write:async()=>{}};
const nativeFetch=window.fetch.bind(window);
window.fetch=(url,options)=>{
  const target=new URL(typeof url==='string'?url:url.url,location.href);
  if(window.__budgetTest.sourceError&&target.pathname.startsWith('/sheets/'))return Promise.resolve(new Response('Simulated sheet error',{status:503}));
  return nativeFetch(url,options);
};
const meta=await (await fetch('/meta')).json();
window.getCurrentAcademicYearBE=()=>Math.max(...meta.years.map(Number));
async function loadScript(src){await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=src;script.onload=resolve;script.onerror=reject;document.body.append(script);});}
await loadScript('/js/core/app.dialog.js');
await loadScript('/js/features/budget/app.budget-org-options.js');
await loadScript('/js/features/budget/app.budget-staff.js');
document.querySelector('[data-budget-staff-tab="meeting"]').hidden=true;
document.getElementById('localAccount').textContent=`บัญชี ${actor.toUpperCase()} · ปี ${getCurrentAcademicYearBE()}`;
document.getElementById('localMeta').textContent=`${({baseline:'สำเนาจริง',candidates:'ทดลองรายการใหม่',large:'ทดลองเกิน 1,000 รายการ'})[meta.mode]} · สำเนาจริง ${meta.originalRequests} รายการ + รายการทดลอง ${meta.addedRequests} รายการ`;
if (meta.mode === 'large') {
  document.getElementById('localMeta').textContent += ` · รวม ${meta.totalRequests.toLocaleString('th-TH')} รายการ (ตารางและสรุปแสดงล่าสุดไม่เกิน 1,000 รายการ แต่รันรหัสตรวจทั้งหมด)`;
}
document.getElementById('localAvatar').textContent=actor.toUpperCase();
for(const button of document.querySelectorAll('[data-reset]')) {
  button.disabled=false;
  button.setAttribute('aria-pressed',String(button.dataset.reset===meta.mode));
  button.onclick=async()=>{ 
  if(!confirm('รีเซ็ตข้อมูลใน Emulator กลับชุดตั้งต้นที่เลือก?'))return;
  for(const item of document.querySelectorAll('[data-reset]'))item.disabled=true;
  document.getElementById('localMeta').textContent='กำลังรีเซ็ตชุดข้อมูลทดลอง…';
  try {
    await f.terminate(db);
    const response=await fetch('/reset',{method:'POST',headers:{'Content-Type':'application/json','X-Budget-Test':'local'},body:JSON.stringify({mode:button.dataset.reset})});
    if(!response.ok)throw new Error('Reset failed');
    location.reload();
  } catch {
    for(const item of document.querySelectorAll('[data-reset]'))item.disabled=false;
    document.getElementById('localMeta').textContent='เปลี่ยนชุดไม่สำเร็จ กรุณารีเฟรชก่อนลองอีกครั้ง';
  }
  };
}
document.getElementById('localSourceError').onchange=event=>{window.__budgetTest.sourceError=event.target.checked;};
document.getElementById('localFailAfter').onchange=event=>{window.__budgetTest.failAfter=event.target.value===''?null:Number(event.target.value);window.__budgetTest.committed=0;};
window.__budgetTest.ready=true;
