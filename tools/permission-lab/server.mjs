import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomBytes,randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {PermissionEngine,PROJECT,HOST} from './engine.mjs';
import {groups,operations,actors,scenarios,supports} from './catalog.mjs';
const staticFiles=new Map([['/',['index.html','text/html']],['/app.js',['app.js','text/javascript']],['/style.css',['style.css','text/css']]]);
const sharedAssets=new Map([
 ['/site-tokens.css',['../../web/css/core/tokens.css','text/css; charset=utf-8']],
 ['/brand.png',['../../web/img/icons/treasurer-icon-192.png','image/png']],
 ['/fonts/kanit-400.ttf',['../../web/fonts/table-preview/font-0.ttf','font/ttf']],
 ['/fonts/kanit-500.ttf',['../../web/fonts/table-preview/font-1.ttf','font/ttf']],
 ['/fonts/kanit-600.ttf',['../../web/fonts/table-preview/font-2.ttf','font/ttf']]
]);
export function createLabServer({port=4198,metadata,engine=new PermissionEngine()}={}){
 const origin=`http://127.0.0.1:${port}`,csrf=randomBytes(24).toString('hex'),jobs=new Map();let active=null,starting=false;
 const summary=job=>({id:job.id,state:job.state,total:job.total,done:job.results.length,passed:job.results.filter(r=>r.status==='pass').length,failed:job.results.filter(r=>r.status==='fail').length,errors:job.results.filter(r=>r.status==='error').length,startedAt:job.startedAt,finishedAt:job.finishedAt,layout:job.layout,scenarioId:job.scenarioId,rules:metadata});
 async function execute(job,selections){
  try {
   for(const operationId of selections.operationIds)for(const actorId of selections.actorIds){
    if(job.cancel){job.state='cancelled';return;}
    const choice={operationId,actorId,scenarioId:job.scenarioId,layout:job.layout};
    try {job.results.push(await engine.run(choice));}
    catch(error){job.results.push({...choice,id:randomUUID(),operation:operations.find(o=>o.id===operationId).label,actor:actors.find(a=>a.id===actorId).label,status:'error',actual:{outcome:'ระบบทดสอบขัดข้อง'},details:{error:{message:error.message}}});job.state='error';return;}
   }
   job.state='completed';
  } finally {job.finishedAt=new Date().toISOString();active=null;}
 }
 const server=http.createServer(async(req,res)=>{
  const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));};
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; font-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
  if(req.headers.host!==`127.0.0.1:${port}`||req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&req.headers.origin!==origin))return json(403,{error:'เปิดหน้าเทสจาก '+origin+' เท่านั้น'});
  try {
   const url=new URL(req.url,origin),route=url.pathname;
   if(req.method==='GET'&&route==='/api/catalog'){
    let connected=false;try{connected=await engine.health();}catch{}
    return json(200,{groups,operations,actors,scenarios,csrf,project:PROJECT,emulator:HOST,connected,rules:metadata,activeJobId:active?.id||null,recentJobs:[...jobs.values()].reverse().map(summary)});
   }
   const jobRoute=route.match(/^\/api\/jobs\/([a-f0-9-]+)(\/cancel)?$/);
   if(req.method==='GET'&&jobRoute&&!jobRoute[2]){
    const job=jobs.get(jobRoute[1]);if(!job)return json(404,{error:'ไม่พบผลทดสอบ'});
    const after=Number(url.searchParams.get('after')||0);if(!Number.isInteger(after)||after<0)return json(400,{error:'ตำแหน่งผลทดสอบไม่ถูกต้อง'});
    return json(200,{...summary(job),results:job.results.slice(after)});
   }
   if(req.method==='POST'){
    if(req.headers['x-permission-lab']!==csrf)return json(403,{error:'กรุณาเปิดหน้าเทสใหม่ก่อนเริ่มทดสอบ'});
    if(req.headers['content-type']!=='application/json')return json(415,{error:'ต้องเป็น JSON'});
    let text='';for await(const chunk of req){text+=chunk;if(text.length>16000)return json(413,{error:'คำขอใหญ่เกินกำหนด'});}
    if(jobRoute?.[2]){const job=jobs.get(jobRoute[1]);if(!job)return json(404,{error:'ไม่พบชุดทดสอบ'});job.cancel=true;return json(200,summary(job));}
    if(route!=='/api/jobs')return json(404,{error:'ไม่พบ API'});
    if(active||starting)return json(409,{error:'มีชุดทดสอบกำลังทำงานอยู่ กรุณารอหรือหยุดชุดเดิมก่อน'});
    const body=JSON.parse(text);
    if(!body||Object.keys(body).some(k=>!['operationIds','actorIds','scenarioId','layout'].includes(k)))return json(400,{error:'ตัวเลือกไม่ถูกต้อง'});
    const {operationIds,actorIds,scenarioId,layout}=body;
    if(!Array.isArray(operationIds)||!Array.isArray(actorIds)||!operationIds.length||!actorIds.length||operationIds.length>operations.length||actorIds.length>actors.length||new Set(operationIds).size!==operationIds.length||new Set(actorIds).size!==actorIds.length||!['grouped-v1','legacy'].includes(layout)||!scenarios.some(s=>s.id===scenarioId)||operationIds.some(id=>!operations.some(o=>o.id===id&&supports(o,scenarioId)))||actorIds.some(id=>!actors.some(a=>a.id===id)))return json(400,{error:'เลือกการดำเนินการ บัญชี และสถานการณ์ที่รองรับ'});
    starting=true;
    try {await engine.health();} finally {starting=false;}
    const job={id:randomUUID(),state:'running',results:[],total:operationIds.length*actorIds.length,layout,scenarioId,startedAt:new Date().toISOString(),cancel:false};
    if(jobs.size>=5)jobs.delete(jobs.keys().next().value);
    jobs.set(job.id,job);active=job;json(202,summary(job));void execute(job,{operationIds,actorIds});return;
   }
   if(req.method==='GET'&&route==='/catalog.mjs'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(await readFile(new URL('catalog.mjs',import.meta.url)));return;}
   const shared=sharedAssets.get(route);
   if(req.method==='GET'&&shared){res.writeHead(200,{'Content-Type':shared[1]});res.end(await readFile(new URL(shared[0],import.meta.url)));return;}
   const asset=staticFiles.get(route);
   if(req.method==='GET'&&asset){const content=await readFile(new URL('public/'+asset[0],import.meta.url));res.writeHead(200,{'Content-Type':asset[1]+'; charset=utf-8'});res.end(content);return;}
   json(404,{error:'ไม่พบหน้านี้'});
  }catch(error){json(error instanceof SyntaxError?400:503,{error:error instanceof SyntaxError?'JSON ไม่ถูกต้อง':error.message});}
 });
 server.on('close',()=>{if(active)active.cancel=true;});return server;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const metadata=JSON.parse(await readFile(new URL('../../.local/permission-lab/manifest.json',import.meta.url),'utf8'));
 createLabServer({metadata}).listen(4198,'127.0.0.1',()=>console.log('Permission Lab: http://127.0.0.1:4198 — local emulator only'));
}
