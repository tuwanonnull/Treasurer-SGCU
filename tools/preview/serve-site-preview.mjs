import {readPositionPreviewData} from './read-staff-position-catalog-preview.mjs';
import http from 'node:http';
import {renderProjectWorkPreview} from './work-requests/project-page.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildSitePreview} from './build-site-preview.mjs';
// Each server keeps its own verified stage even when another build rewrites dist.
const root = await buildSitePreview();
await fs.access(path.join(root,'index.html'));
const imageRoot=fileURLToPath(new URL('../../web/img/',import.meta.url));
const preview=fileURLToPath(new URL('./',import.meta.url));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.ttf':'font/ttf','.webmanifest':'application/manifest+json'};
const server=http.createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,'http://localhost');const pathname=decodeURIComponent(url.pathname);
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);return res.end('Preview server accepts reads only');}
 if(pathname==='/project-work'){
   res.setHeader('Content-Type','text/html; charset=utf-8');
   res.end(req.method==='HEAD'?undefined:await renderProjectWorkPreview({live:true}));
   return;
 }
 if(pathname==='/preview-data'){
 res.setHeader('Content-Type','application/json; charset=utf-8');
 try { return res.end(JSON.stringify(await readPositionPreviewData())); }
 catch { res.statusCode=503;return res.end(JSON.stringify({error:'โหลดชุดข้อมูลตำแหน่งไม่สำเร็จ กรุณาตรวจ snapshot จาก preview:staff-positions:refresh'})); }
 }
 if(pathname==='/sw.js'){res.setHeader('Content-Type','text/javascript');return res.end("self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',()=>self.registration.unregister());");}
 const files={'/project-config.js':'work-requests/project-config.js','/project-preview.css':'work-requests/project-preview.css','/project-live-view.js':'work-requests/project-live-view.js','/preview/staff-requests':'staff-requests-preview.html','/preview/positions':'staff-position-preview.html','/staff-position-preview.js':'staff-position-preview.js'};
 let file=files[pathname]?path.join(preview,files[pathname]):path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!files[pathname]&&!file.startsWith(root+path.sep)){res.writeHead(404);return res.end();}
 // Images are source assets, not transformed build outputs. Serve them from
 // the stable source tree so a dist rebuild cannot break preview logos.
 if(pathname.startsWith('/img/')) {
   file=path.resolve(imageRoot, '.'+pathname.slice(4));
   if(!file.startsWith(imageRoot)){res.writeHead(404);return res.end();}
 }
 let body=await fs.readFile(file);const ext=path.extname(file);
 if((pathname==='/' || pathname==='/index.html') && url.searchParams.get('previewLogin')==='project-work'){
   body=body.toString().replace('</head>', `<script>
     window.addEventListener('sgcu:auth-state', event => {
       const user = window.sgcuAuth?.auth.currentUser;
       if (user && event.detail?.isAuthenticated && event.detail.uid === user.uid) location.replace('/project-work');
     });
   </script></head>`);
 }
 if(pathname==='/preview/staff-requests')body=body.toString().replaceAll('href="/"','href="/preview/positions"');
 if(pathname==='/preview/positions')body=body.toString().replace('<main class="position-preview">','<main class="position-preview"><a href="/preview/staff-requests" style="display:inline-block;margin-bottom:16px;color:var(--theme-pink-700)">‹ สตาฟและคำขอ</a>');
 res.setHeader('Content-Type',(types[ext]||'application/octet-stream')+(/\.(html|js|css|json|svg|webmanifest)$/.test(ext)?'; charset=utf-8':''));res.end(req.method==='HEAD'?undefined:body);
 }catch{res.writeHead(404);res.end('Not found');}
});
server.listen(Number(process.env.PORT || 4181), '127.0.0.1', () =>
  console.log(`Site preview: http://127.0.0.1:${server.address().port}/#staff-approval`));
