import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
export async function startContentPreview({port=4291}={}) {
  const host=process.env.FIRESTORE_EMULATOR_HOST;
  if(!/^127\.0\.0\.1:\d+$/.test(host||''))throw Error('Loopback emulator required');
  const partial=await readFile('web/partials/content-management-staff.html','utf8');
  const server=http.createServer(async(req,res)=>{
    try {
      if(req.headers.host!==`127.0.0.1:${port}`)throw Error('Local host only');
      res.setHeader('Cache-Control','no-store');
      res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'");
      const url=new URL(req.url,`http://127.0.0.1:${port}`);
      if(url.pathname.startsWith('/firestore')) {
        if(req.headers.origin&&req.headers.origin!==`http://127.0.0.1:${port}`)throw Error('Local origin only');
        const suffix=url.pathname.slice('/firestore'.length);
        if(!['GET','POST'].includes(req.method)||(req.method==='POST'&&!suffix.endsWith(':runQuery')&&suffix!==':commit'))throw Error('Unsupported operation');
        let body='';for await(const chunk of req){body+=chunk;if(body.length>500000)throw Error('Body too large');}
        const response=await fetch(`http://${host}/v1/projects/demo-content-rehearsal/databases/(default)/documents${suffix}${url.search}`,{method:req.method,headers:{'Content-Type':'application/json',...(req.headers.authorization?{Authorization:req.headers.authorization}:{})},...(body?{body}:{}),signal:AbortSignal.timeout(15000)});
        res.statusCode=response.status;res.setHeader('Content-Type','application/json');res.end(await response.text());return;
      }
      if(url.pathname==='/') {
        const page=url.searchParams.get('page')==='docs'?'content-documents-staff':url.searchParams.get('page')==='news'?'content-news-staff':'public';
        const html=partial.replace(`class="page-view" data-page="${page}"`,`class="page-view active" data-page="${page}"`);
        res.setHeader('Content-Type','text/html; charset=utf-8');
        res.end(`<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ซ้อมย้ายข่าวและเอกสาร</title><link rel="stylesheet" href="/web/css/style.css"><style>body{padding:24px}.page-view{display:none}.page-view.active{display:block}.lab{padding:16px;border:1px solid #ddd;margin-bottom:16px}#public-view{max-width:1000px;margin:auto}.content-admin-editor[open]{max-height:90vh;overflow:auto}</style><body><div class="lab">ซ้อมใน Emulator · ข้อมูลจำลอง · บทบาท ${url.searchParams.get('role')==='staff'?'สตาฟ':'ผู้ชม'}</div>${page==='public'?'<main id="public-view"><h1>ข่าวและเอกสาร</h1><section id="newsList"></section><h2>เอกสารดาวน์โหลด</h2><select id="downloadCategorySelect" aria-label="หมวดเอกสาร"><option value="all">ทั้งหมด</option></select><section id="downloadList"></section></main>':html}<script src="/bridge.js"></script><script src="/web/js/core/app.content-layout.js"></script><script src="/web/js/core/app.audit-log.js"></script><script src="/web/js/features/news/app.news.js"></script><script src="/web/js/features/docs/app.downloads.js"></script><script src="/web/js/features/content/app.content-management.js"></script><script>if(${JSON.stringify(page)}==='public'){loadNewsFromSheet();loadDownloadDocuments();}</script></body></html>`);return;
      }
      const file=url.pathname==='/bridge.js'?'tools/migrations/content-preview-bridge.js':url.pathname.startsWith('/web/')?url.pathname.slice(1):null;
      if(!file||path.resolve(file).startsWith(path.resolve('web')+path.sep)===false&&file!=='tools/migrations/content-preview-bridge.js'){res.statusCode=404;res.end();return;}
      const types={'.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.woff':'font/woff','.png':'image/png','.svg':'image/svg+xml'};
      res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));
    }catch{res.statusCode=500;res.end('Local rehearsal request failed');}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  return server;
}
