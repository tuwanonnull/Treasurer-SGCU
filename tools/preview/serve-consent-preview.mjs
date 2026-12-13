import http from 'node:http';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {buildSitePreview} from './build-site-preview.mjs';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8397'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:8398'||process.env.GCLOUD_PROJECT!=='demo-consent-debug')throw Error('Dedicated consent emulators required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore'),{getAuth}=require('firebase-admin/auth');
const app=initializeApp({projectId:'demo-consent-debug'}),db=getFirestore(app),auth=getAuth(app);
await db.doc('system/migrations/control/runtime').set({epoch:2,writesPaused:false,layouts:{identity:'grouped-v1',personnel:'grouped-v1'}});
for(const cohort of ['identity','personnel'])await db.doc('system/migrations/layout/'+cohort).set({activeLayout:'grouped-v1',writesPaused:false});
const root=await buildSitePreview(),vendor=path.resolve('.local/full-site-preview/vendor');
const html=await readFile(path.join(root,'index.html'),'utf8'),source=await readFile('web/js/core/app.init.js','utf8');
// Build expansion removes include comments: end at the consent modal's footer instead.
const modalEnd=html.indexOf('id="globalConsentConfirm"');
const modalMarkup=html.slice(html.indexOf('<!-- Terms of Service v4 -->'),html.indexOf('</div>',html.indexOf('</div>',html.indexOf('</div>',modalEnd)+6)+6)+6);
const styles=[...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map(m=>m[0]).join('\n');
const constants=source.slice(source.indexOf('  let consentAuthIdentity ='),source.indexOf('  const featureLoader ='));
const logic=source.slice(source.indexOf('  const getConsentSubjects ='),source.indexOf('  window.addEventListener("sgcu:auth-state", async'));
const client=`import {initializeApp} from '/vendor/firebase-app.js';
import {getAuth,connectAuthEmulator,signInWithEmailAndPassword,signOut} from '/vendor/firebase-auth.js';
import {getFirestore,connectFirestoreEmulator,doc,getDoc,getDocFromServer,setDoc,serverTimestamp} from '/vendor/firebase-firestore.js';
const fixture=JSON.parse(document.getElementById('fixture').textContent);
const app=initializeApp({apiKey:'demo-consent-debug',projectId:'demo-consent-debug',authDomain:'demo-consent-debug.firebaseapp.com'});
const auth=getAuth(app),db=getFirestore(app);connectAuthEmulator(auth,'http://127.0.0.1:8398',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8397);
window.sgcuAuth={auth,signOut};window.sgcuFirestore={db,doc,getDoc,setDoc,serverTimestamp};
globalThis.sgcuPeopleLayout={collection:()=> 'identity/main/users'};
const pageViews=[],currentPage='home';let pendingConsentPage=null;const setStaffViewMode=()=>{};
async function switchPage(){
 if(!auth.currentUser){document.getElementById('result').textContent='ออกจากระบบแล้ว';return;}
 const snap=await getDocFromServer(doc(db,'identity/main/users',auth.currentUser.uid));
 const data=snap.data();
 document.getElementById('result').textContent=data?.globalServiceConsentVersion==='v4'&&data?.privacyNoticeVersion==='v4'?'บันทึกสำเร็จ — อ่านยืนยันจากฐานข้อมูลทดสอบแล้ว':'ยังไม่มีข้อมูลการยอมรับ';
}
${constants}\n${logic}
await signInWithEmailAndPassword(auth,fixture.email,fixture.password);
showGlobalConsentModal();
document.getElementById('result').textContent='พร้อมทดสอบ — '+fixture.label;
`;
const server=http.createServer(async(req,res)=>{
 try{
  if(!['127.0.0.1:4188','localhost:4188'].includes(req.headers.host)){res.writeHead(403).end();return;}
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; connect-src 'self' http://127.0.0.1:8397 http://127.0.0.1:8398; frame-src 'none'; object-src 'none'");
  const url=new URL(req.url,'http://127.0.0.1:4188');
  if(req.method!=='GET'){res.writeHead(405).end();return;}
  if(url.pathname==='/'){
   const mode=['expired','revoked'].includes(url.searchParams.get('case'))?url.searchParams.get('case'):'active';
   const uid='consent-'+randomUUID(),email=uid+'@example.test',password='Local-consent-test-49';
   await auth.createUser({uid,email,password,emailVerified:true});
   await db.doc('identity/main/emailAccess/'+email).set({email,status:'approved',active:mode!=='revoked',startsAt:new Date(Date.now()-3600000),endsAt:new Date(Date.now()+(mode==='expired'?-1000:3600000))});
   const label={active:'บัญชีสิทธิ์ชั่วคราวที่ยังใช้งานได้',expired:'บัญชีสิทธิ์หมดอายุ — ต้องบันทึกไม่ได้',revoked:'บัญชีถูกถอนสิทธิ์ — ต้องบันทึกไม่ได้'}[mode];
   res.setHeader('Content-Type','text/html; charset=utf-8');
   res.end(`<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ทดสอบบันทึกข้อกำหนด</title>${styles}</head><body><main style="padding:32px"><h1>ทดสอบบันทึกข้อกำหนด</h1><p>ข้อมูลจำลองในเครื่อง · ใช้หน้าต่างและโค้ดบันทึกจากเว็บจริง · ไม่ต้องเข้าสู่ระบบด้วยบัญชีจริง</p><p><a href="/">สิทธิ์ชั่วคราวใช้งานได้</a> · <a href="/?case=expired">หมดอายุ</a> · <a href="/?case=revoked">ถอนสิทธิ์</a></p><p id="result" role="status">กำลังเตรียมบัญชีจำลอง…</p></main>${modalMarkup}<script type="application/json" id="fixture">${JSON.stringify({email,password,label})}</script><script type="module" src="/consent-test.js"></script></body></html>`);return;
  }
  if(url.pathname==='/consent-test.js'){res.setHeader('Content-Type','text/javascript');res.end(client);return;}
  const base=url.pathname.startsWith('/vendor/')?vendor:root;
  const file=path.resolve(base,decodeURIComponent(url.pathname.slice(base===vendor?8:1)));
  if(!file.startsWith(base+path.sep)){res.writeHead(403).end();return;}
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf'})[path.extname(file)]||'application/octet-stream');
  res.end(await readFile(file));
 }catch(error){console.error(error.message);res.writeHead(500).end('Preview unavailable');}
});
server.listen(4188,'127.0.0.1',()=>console.log('Consent preview: http://127.0.0.1:4188/'));
