import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {ROOT,LOCAL,PORTS,ORIGIN,csvText} from './shared.mjs';
import {readSnapshot,seed} from './seed.mjs';
export async function serve(initialMeta) {
  let meta=initialMeta,resetting=false;
  const snapshot=await readSnapshot();
  const partial=(await fs.readFile(path.join(ROOT,'web/partials/budget-approval-staff.html'),'utf8')).replace('class="page-view is-budget-loading"','class="page-view active is-budget-loading"');
  const html=`<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ทดสอบรหัสโครงการ · Emulator</title><link rel="stylesheet" href="/css/style.css"><style>body{display:block}.local-tools{padding:18px;background:#fff3cd;color:#513c00;display:grid;gap:10px;position:relative;z-index:10}.local-tools nav{display:flex;gap:8px;flex-wrap:wrap}.page-view.active{display:block}.local-tools input[type=number]{width:80px}.local-tools a{color:#513c00;text-decoration:underline}</style><body><aside class="local-tools"><strong>โหมดทดสอบในเครื่อง · สำเนาข้อมูลจริง · บันทึกเฉพาะ Emulator</strong><span id="localMeta">กำลังโหลด...</span><span id="localAccount"></span><nav><button class="btn-ghost" data-reset="baseline">รีเซ็ต: สำเนาจริง</button><button class="btn-ghost" data-reset="candidates">รีเซ็ต: เพิ่มรายการใหม่ 12 รายการ</button><button class="btn-ghost" data-reset="large">รีเซ็ต: เกิน 1,000 รายการ</button><a href="#budgetRunProjectCodeBtn">ไปที่ปุ่มรันรหัส</a><a href="/?actor=b#budget-approval-staff" target="_blank" rel="noopener">เปิดบัญชี B สำหรับทดสอบพร้อมกัน</a></nav><label><input type="checkbox" id="localSourceError">จำลองโหลดสถานะโครงการไม่สำเร็จ</label><label>จำลองหยุดหลังบันทึกสำเร็จ <input id="localFailAfter" type="number" min="0" placeholder="ไม่หยุด"> รายการ (ล้างช่องนี้เพื่อทำต่อ)</label></aside>${partial}<script src="/vendor/papa.js"></script><script src="/vendor/chart.js"></script><script src="/local-config.js"></script><script src="/js/core/app.helpers.js"></script><script src="/js/features/project/app.data.js"></script><script type="module" src="/local-bootstrap.js"></script></body></html>`;
  const csp=`default-src 'self'; connect-src 'self' http://127.0.0.1:${PORTS.auth} http://127.0.0.1:${PORTS.firestore}; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-src 'none'; object-src 'none'; form-action 'self'; base-uri 'none'`;
  const types={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.jpg':'image/jpeg','.webp':'image/webp'};
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('Content-Security-Policy',csp);res.setHeader('X-Content-Type-Options','nosniff');
    const send=(status,type,body)=>{res.writeHead(status,{'Content-Type':type});res.end(body);};
    try{
      if(!['127.0.0.1:4193','localhost:4193'].includes(req.headers.host))return send(403,'text/plain','Local only');
      const url=new URL(req.url,ORIGIN);
      if(url.pathname==='/reset'&&req.method==='POST'){
        if(![ORIGIN,'http://localhost:4193'].includes(req.headers.origin)||req.headers['x-budget-test']!=='local')return send(403,'text/plain','Same-origin test request required');
        if(resetting)return send(409,'text/plain','Reset in progress');
        let body='';for await(const chunk of req){body+=chunk;if(body.length>1024)throw Error('Body too large');}
        resetting=true;try{meta=await seed(JSON.parse(body).mode);}finally{resetting=false;}
        return send(200,'application/json',JSON.stringify(meta));
      }
      if(req.method!=='GET')return send(405,'text/plain','Method not allowed');
      if(url.pathname==='/')return send(200,'text/html; charset=utf-8',html);
      if(url.pathname==='/meta')return send(200,'application/json',JSON.stringify(meta));
      if(url.pathname==='/local-config.js')return send(200,'text/javascript',`var SGCU_APP_CONFIG={firestore:{},org:{},sheets:{projectSources:'/sheets/sources.csv'}};var PROJECT_SOURCES_CSV_URL='/sheets/sources.csv';var orgFilters=[];`);
      if(url.pathname==='/local-bootstrap.js')return send(200,'text/javascript',await fs.readFile(path.join(ROOT,'tools/emulator/budget-codes/bootstrap.js')));
      if(url.pathname==='/sheets/sources.csv')return send(200,'text/csv; charset=utf-8',csvText([['ชุดทดสอบ'],[],['ปี','แหล่งข้อมูล'],...Object.keys(snapshot.sheets).map(year=>[year,`/sheets/${year}.csv`,'','TRUE'])]));
      const year=url.pathname.match(/^\/sheets\/(25\d{2})\.csv$/)?.[1];
      if(year&&snapshot.sheets[year])return send(200,'text/csv; charset=utf-8',snapshot.sheets[year]);
      let base,relative;
      if(url.pathname.startsWith('/vendor/')){base=path.join(LOCAL,'vendor');relative=url.pathname.slice(8);}
      else if(/^\/(css|js|img|fonts)\//.test(url.pathname)){base=path.join(ROOT,'dist');relative=url.pathname.slice(1);}
      else return send(404,'text/plain','Not found');
      const file=path.resolve(base,decodeURIComponent(relative));
      if(!file.startsWith(base+path.sep))return send(403,'text/plain','Forbidden');
      return send(200,types[path.extname(file)]||'application/octet-stream',await fs.readFile(file));
    }catch{return send(500,'text/plain','Local test request failed');}
  });
  await new Promise(resolve=>server.listen(PORTS.web,'127.0.0.1',resolve));
  console.log(`Budget code test: ${ORIGIN}/#budget-approval-staff`);
  return server;
}
