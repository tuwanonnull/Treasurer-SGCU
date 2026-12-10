import http from 'node:http';
import {readScriptSource} from '../lib/source-includes.mjs';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
export async function startOrganizationPreview({port=4292,budgetHandler=null,budgetHttp=false,browserSdk=false}={}) {
  const host=process.env.FIRESTORE_EMULATOR_HOST;
  if(browserSdk&&(process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9103'||host!=='127.0.0.1:8301'))throw Error('Expected SDK demo emulators');
  if(!/^127\.0\.0\.1:\d+$/.test(host||''))throw Error('Loopback emulator required');
  const partial=await readFile('web/partials/org-representative-approval-staff.html','utf8');
  const login=await readFile('web/partials/login.html','utf8');
  const applicantButton=login.match(/<button id="budgetRepresentativeApplyBtn"[\s\S]*?<\/button>/)?.[0].replace(' hidden','')||'';
  const applicant=await readFile('web/partials/budget-approval-request.html','utf8');
  const staff=await readFile('web/partials/staff-approval.html','utf8');
  const server=http.createServer(async(req,res)=>{
    try {
      if(req.headers.host!==`127.0.0.1:${port}`)throw Error('Local host only');
      res.setHeader('Cache-Control','no-store');
      res.setHeader('Content-Security-Policy',`default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self' ${budgetHandler||budgetHttp?'http://127.0.0.1:5001':''} ${browserSdk?'http://127.0.0.1:8301 http://127.0.0.1:9103':''}; object-src 'none'; frame-ancestors 'none'`);
      const url=new URL(req.url,`http://127.0.0.1:${port}`);
      if(url.pathname==='/budgetRequests'&&budgetHandler) {
        if(req.headers.origin&&req.headers.origin!==`http://127.0.0.1:${port}`)throw Error('Local origin only');
        const chunks=[];let size=0;
        for await(const chunk of req){size+=chunk.length;if(size>513000){res.statusCode=400;res.end();return;}chunks.push(chunk);}
        const rawBody=Buffer.concat(chunks);let body;
        try{body=rawBody.length?JSON.parse(rawBody.toString('utf8')):{};}catch{res.statusCode=400;res.end();return;}
        const request={method:req.method,rawBody,body,get:key=>req.headers[key.toLowerCase()],is:type=>(req.headers['content-type']||'').split(';')[0].trim()===type};
        const response={set:(key,value)=>{res.setHeader(key,value);return response;},status:code=>{res.statusCode=code;return response;},send:value=>res.end(value),json:value=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));}};
        await budgetHandler(request,response);return;
      }
      if(url.pathname.startsWith('/firestore')) {
        if(req.headers.origin&&req.headers.origin!==`http://127.0.0.1:${port}`)throw Error('Local origin only');
        const suffix=url.pathname.slice('/firestore'.length);
        if(!['GET','POST'].includes(req.method)||(req.method==='POST'&&!suffix.endsWith(':runQuery')&&suffix!==':commit'))throw Error('Unsupported operation');
        let body='';for await(const chunk of req){body+=chunk;if(body.length>500000)throw Error('Body too large');}
        const response=await fetch(`http://${host}/v1/projects/demo-organization-rehearsal/databases/(default)/documents${suffix}${url.search}`,{method:req.method,headers:{'Content-Type':'application/json',...(req.headers.authorization?{Authorization:req.headers.authorization}:{})},...(body?{body}:{}),signal:AbortSignal.timeout(15000)});
        res.statusCode=response.status;res.setHeader('Content-Type','application/json');res.end(await response.text());return;
      }
      if(browserSdk&&/^\/vendor\/firebase-(app|auth|firestore)\.js$/.test(url.pathname)){
        res.setHeader('Content-Type','text/javascript');res.end(await readFile('.local/organization-sdk-rehearsal'+url.pathname));return;
      }
      if(url.pathname==='/') {
        res.setHeader('Content-Type','text/html; charset=utf-8');
        const activePage=url.searchParams.get('page')==='applicant'?'budget-approval-request':url.searchParams.get('page')==='directory'?'staff-directory-staff':'org-representative-approval-staff';
        const scripts=['core/app.dialog.js','core/app.organization-layout.js','core/app.audit-log.js','core/app.student-id.js','features/staff/app.staff-access.shared.js','features/staff/app.staff-access.catalog.js','features/staff/app.staff-access.catalog-view.js','features/staff/app.staff-year-store.js'];
        let html=`<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/web/css/style.css"><style>body{padding:24px}.page-view{display:none}.page-view[data-page="${activePage}"]{display:block}</style><body><p>Emulator · ข้อมูลจำลอง</p>${activePage==='budget-approval-request'?applicantButton:''}${(partial+staff+applicant).replaceAll('section-appear','section-appear section-visible').replace(`class="page-view" data-page="${activePage}"`, `class="page-view active" data-page="${activePage}"`)}<script src="/bridge.js"></script>${scripts.map(s=>'<script src="/web/js/'+s+'"></script>').join('')}<script>getDocs(window.sgcuFirestore.query(collection(null,'organizations/main/catalog'),window.sgcuFirestore.where('status','==','active'))).then(snapshot=>{orgFilters=snapshot.docs.map(d=>({id:d.id,...d.data()}));const script=document.createElement('script');script.src=${JSON.stringify(activePage==='budget-approval-request'?'/web/js/features/budget/app.budget-request.js':'/web/js/features/staff/app.staff-access.js')};document.body.append(script);});</script></body></html>`;
        if(browserSdk){
          const start=html.indexOf('<script src="/bridge.js">');
          const preload=html.slice(html.indexOf('<script>getDocs(',start)+8,html.indexOf('</script></body>',start));
          html=html.slice(0,start)+'<script src="/sdk.js"></script><script>(async()=>{await window.sgcuOrganizationSdkReady;for(const src of '+JSON.stringify(scripts.map(s=>'/web/js/'+s))+'){await new Promise((resolve,reject)=>{const script=document.createElement("script");script.src=src;script.onload=resolve;script.onerror=reject;document.body.append(script);});}'+preload+'})().catch(error=>{console.error(error);document.body.dataset.sdkError=error.message;});</script></body></html>';
        }
        res.end(html);return;
      }
      const file=browserSdk&&url.pathname==='/sdk.js'?'tools/migrations/organization-preview-sdk.js':url.pathname==='/bridge.js'?'tools/migrations/organization-preview-bridge.js':url.pathname.startsWith('/web/')?url.pathname.slice(1):null;
      if(!file||path.resolve(file).startsWith(path.resolve('web')+path.sep)===false&&!['tools/migrations/organization-preview-bridge.js','tools/migrations/organization-preview-sdk.js'].includes(file)){res.statusCode=404;res.end();return;}
      const types={'.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.woff':'font/woff','.png':'image/png','.svg':'image/svg+xml'};
      res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(file.endsWith('.js')&&file.startsWith('web/')?readScriptSource(file):await readFile(file));
    }catch{res.statusCode=500;res.end('Local rehearsal request failed');}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  return server;
}
