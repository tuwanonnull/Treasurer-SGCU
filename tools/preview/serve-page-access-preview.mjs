import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const read=file=>fs.readFile(path.join(root,file),'utf8');
function declaration(source,name){const start=source.indexOf(`  const ${name} =`);if(start<0)throw new Error(`Missing ${name}`);return source.slice(start,source.indexOf('\n  };',start)+5)}
const server=http.createServer(async(req,res)=>{
 try {
 if(req.url==='/style.css'){res.setHeader('Content-Type','text/css; charset=utf-8');return res.end(await read('dist/css/style.css'))}
 if(req.url!=='/'){res.writeHead(404);return res.end()}
 const [catalog,forms,layout,css]=await Promise.all(['web/js/features/staff/app.staff-access.js','web/js/features/staff/app.staff-access.parts/position-catalog-forms.js.inc','web/js/features/staff/app.staff-management-layout.js','web/css/pages/staff-management-layout.css'].map(read));
 const options=catalog.match(/const STAFF_PAGE_OPTIONS = (\[[\s\S]*?\n  \]);/)[0];
 const start=layout.indexOf(" const pagesBox=$('staffPositionAllowedPages');");
 const end=layout.indexOf('\n const observer=new MutationObserver(groupPositions)',start);
 if(start<0||end<0)throw new Error('Page access layout unavailable');
 const script=`const $=id=>document.getElementById(id);const positionAllowedPagesEl=$('staffPositionAllowedPages');${options}
 const normalizeConfiguredAllowedPages=pages=>pages;const toSafeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
 ${declaration(forms,'renderPositionAllowedPageOptions')}
 ${declaration(forms,'syncAllPagesCheckbox')}
 ${declaration(forms,'handleAllowedPagesToggle')}
 renderPositionAllowedPageOptions([]);
 positionAllowedPagesEl.addEventListener('change',event=>handleAllowedPagesToggle(event,positionAllowedPagesEl));
 ${layout.slice(start,end)}
 $('reset').onclick=()=>renderPositionAllowedPageOptions([]);
 $('example').onclick=()=>renderPositionAllowedPageOptions(['dashboard-staff','project-live-staff','budget-approval-staff']);
 $('theme').onclick=()=>document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';`;
 res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Cache-Control','no-store');
 res.end(`<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ทดลองหน้าที่เข้าถึงได้</title><link rel="stylesheet" href="/style.css"><style>${css}
 body{padding:24px;margin:0}main{max-width:960px;margin:auto}.preview-actions{display:flex;gap:8px;flex-wrap:wrap;margin:20px 0}#staffPositionManageForm{display:block}.staff-position-field-pages{padding:16px!important}html[data-theme=dark] body{background:#18181b;color:#fafafa}@media(max-width:600px){body{padding:12px}}</style>
 <main><p>สตาฟและคำขอ / ตั้งค่าตำแหน่ง</p><h1>ทดลองหน้าที่เข้าถึงได้</h1><p>หน้าทดลองการเลือกสิทธิ์ ไม่เชื่อมข้อมูลจริงและไม่บันทึกการเปลี่ยนแปลง</p><div class="preview-actions"><button class="btn-ghost" id="example">ลองเลือกงานโครงการและงบประมาณ</button><button class="btn-ghost" id="reset">ล้างการเลือก</button><button class="btn-ghost" id="theme">สลับโหมดสี</button></div><div id="staffPositionManageForm"><div class="staff-position-field staff-position-field-pages"><label class="login-label">หน้าที่เข้าถึงได้</label><p id="staffPositionPagesHint" class="live-label-note">เลือกหน้าสำหรับตำแหน่งนี้ หากไม่เลือก จะเข้าถึงได้เฉพาะหน้าบัญชี ไม่มีหน้าสตาฟ</p><div id="staffPositionAllowedPages" role="group" aria-label="หน้าที่เข้าถึงได้" aria-describedby="staffPositionPagesHint"></div></div></div></main><script>${script}</script></html>`);
 }catch(error){res.writeHead(500);res.end(error.message)}
});
server.listen(Number(process.env.PORT || 4312),'127.0.0.1',()=>console.log(`Page access preview: http://127.0.0.1:${process.env.PORT || 4312}/`));
