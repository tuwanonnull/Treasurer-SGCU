import http from 'node:http';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
export async function startOrganizationFullSite({services=false,people=false,system=false,cutoverState=null}={}){
 if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8301'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9103'||process.env.GCLOUD_PROJECT!=='demo-organization-rehearsal')throw Error('Dedicated demo emulators required');
 const root=path.resolve('dist'),vendor=path.resolve('.local/organization-sdk-rehearsal/vendor');
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' http://127.0.0.1:8301 http://127.0.0.1:9103 http://127.0.0.1:5003; img-src 'self' data:; font-src 'self'; object-src 'none'; frame-src 'none'");
  try{
   if(req.headers.host!=='127.0.0.1:4293'||req.method!=='GET'){res.writeHead(403).end();return;}
   const url=new URL(req.url,'http://127.0.0.1:4293');
   if(url.pathname==='/empty.csv'){res.setHeader('Content-Type','text/csv');res.end(services?'ประเภท,รหัสพัสดุ,รายการ,ที่เก็บ,อนุมัติการยืม,จำนวนทั้งหมด,ยืมอยู่,ชำรุด,คงเหลือ,หน่วย,หมายเหตุ\nอุปกรณ์,A001,พัสดุทดสอบ,จำลอง,true,10,0,0,10,ชิ้น,\n':'ปี,แหล่งข้อมูล\n');return;}
   const base=url.pathname.startsWith('/vendor/')?vendor:root;
   const file=path.resolve(base,decodeURIComponent(url.pathname==='/'?'index.html':url.pathname.slice(base===vendor?8:1)));
   if(!file.startsWith(base+path.sep)){res.writeHead(403).end();return;}
   const ext=path.extname(file),types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.json':'application/json'};
   let data=await readFile(file);
   if(['.html','.js'].includes(ext)){
    data=data.toString().replaceAll('https://www.gstatic.com/firebasejs/10.12.2/','/vendor/').replaceAll('https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js','/vendor/chart.js').replaceAll('https://cdn.jsdelivr.net/npm/papaparse@5.4.1/papaparse.min.js','/vendor/papa.js');
    if(ext==='.html')data=data.replace(/<link\b[^>]*(?:fonts.googleapis.com|rel="preconnect")[^>]*>/g,'');
    if(url.pathname.endsWith('/app.config.js'))data=data.replace('firestore: {',(services?"firestore: { serviceLayouts: {borrowing: 'grouped-v1', rooms: 'grouped-v1', budget: 'grouped-v1'}, organizationLayout: 'grouped-v1', contentLayout: 'grouped-v1',":"firestore: { organizationLayout: 'grouped-v1', contentLayout: 'grouped-v1',")).replace('onboarding: { enabled: true','onboarding: { enabled: false').replace('projectLive: {\n    enabled: true','projectLive: {\n    enabled: false').replace(/https:\/\/docs.google.com\/spreadsheets\/[^"\s]+/g,'/empty.csv');
    if(services&&url.pathname==='/meeting-room-calendar.html')data=data.replace('getFirestore,','getFirestore, connectFirestoreEmulator,').replace('initializeApp(firebaseConfig)',"initializeApp({...firebaseConfig,projectId: 'demo-organization-rehearsal'})").replace('const db = getFirestore(app);',"const db = getFirestore(app); connectFirestoreEmulator(db, '127.0.0.1', 8301);");
    if(system&&url.pathname.endsWith('/app.config.js'))data=data.replace('firestore: {',`firestore: { systemLayouts: ${JSON.stringify(Object.fromEntries(['configuration','cache','audit','retention','notifications','analytics','migration-state'].map(c=>[c,'grouped-v1'])))},`);
    if(people&&url.pathname.endsWith('/app.config.js'))data=data.replace('firestore: {',"firestore: { peopleLayouts: {identity: 'grouped-v1', personnel: 'grouped-v1'},");
    if(system&&url.pathname.endsWith('/app.firebase-bootstrap.js'))data=data.replaceAll('if (["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)) return null;','').replaceAll('if (["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) return null;','').replaceAll('if (["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) return;','');
    if(cutoverState&&url.pathname.endsWith('/app.config.js')){data=data.replace('firestore: {',`firestore: { layoutEpoch: ${cutoverState.epoch}, serviceLayouts: {borrowing:'grouped-v1',rooms:'grouped-v1',budget:'grouped-v1'},`);if(!cutoverState.grouped)data=data.replaceAll('grouped-v1','legacy');}
    if(url.pathname.endsWith('/app.firebase-bootstrap.js'))data=data.replaceAll('demo-budget-meeting','demo-organization-rehearsal').replaceAll('127.0.0.1:9098','127.0.0.1:9103').replaceAll("'127.0.0.1', 8089","'127.0.0.1', 8301");
    data=data.replaceAll('http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/budgetRequests','http://127.0.0.1:5003/demo-organization-rehearsal/asia-southeast1/budgetRequests');
    if(people)data=data.replaceAll('http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/', 'http://127.0.0.1:5003/demo-organization-rehearsal/asia-southeast1/');
   }
   res.setHeader('Content-Type',types[ext]||'application/octet-stream');res.end(data);
  }catch{res.writeHead(404).end();}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(4293,'127.0.0.1',resolve);});return server;
}
