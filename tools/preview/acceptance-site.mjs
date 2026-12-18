import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createAcademicYearTestRuntime} from '../lib/academic-year-test-runtime.mjs';
const annualRuntime=createAcademicYearTestRuntime();
const root=path.resolve(fileURLToPath(new URL('../../dist/',import.meta.url)));
const read=name=>readFile(new URL(name,import.meta.url),'utf8');
const scripts={
 '/signer-name-parts.mjs':'signer-name-parts.mjs',
 '/annual-workspace.js':'annual-workspace.js',
 '/annual-years.js':'../../web/js/features/staff/app.academic-years.js',
 '/annual-signers.js':'../../web/js/features/project/app.document-signers.js',
 '/student-id.js':'../../web/js/core/app.student-id.js',
 '/preview-site.js':'acceptance-site.js',
 '/staff-layout.js':'../../web/js/features/staff/app.staff-management-layout.js',
 '/mobile-account.js':'../../web/js/core/mobile/app.mobile-account.js',
 '/mobile-directory.js':'../../web/js/core/mobile/app.mobile-directory.js',
 '/admin.js':'../../web/js/features/staff/app.system-admin.js',
 '/invite.js':'../../web/js/integrations/app.admin-invitations.js',
 '/bridge.mjs':'../../web/js/integrations/app.system-admin-access.js'
};
export async function serveAcceptanceSite(req,res){
 const url=new URL(req.url,'http://localhost');
 const pathname=decodeURIComponent(url.pathname);
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-src 'none'; form-action 'none'");
 try {
  if(pathname==='/preview-api/academic-years'&&req.method==='POST'){
   let body='';for await(const chunk of req){body+=chunk;if(body.length>4096){res.writeHead(413);return res.end();}}
   try{
    const actor={primary:'admin',head:'head69',backup:'staff'}[req.headers.authorization?.replace('Bearer ','')];
    const result=await annualRuntime.call(actor,JSON.parse(body));
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
   }catch(error){res.writeHead(error.status||400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:error.message}));}
  }
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
  let body,type;
  if(pathname==='/'||pathname==='/index.html'){
   body=await readFile(path.join(root,'index.html'),'utf8');
   body=body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*href=["']https?:[^>]*>/gi,'');
   const banner='<aside id="previewSiteBar" aria-label="หน้าทดสอบ"><span>หน้าทดสอบทั้งเว็บ · ข้อมูลจำลอง</span><label>บัญชี <select id="previewIdentity"><option value="primary">แอดมินหลัก</option><option value="backup">บัญชีสำรอง</option><option value="head">หัวหน้าสตาฟ</option></select></label><button id="previewReset" type="button">เริ่มจำลองแอดมินใหม่</button><a href="/acceptance">ชุดทดสอบ 5 หมวด</a><span id="previewSiteNotice" role="status">ทดลองจัดการแอดมินได้ ส่วนบริการอื่นใช้ตรวจการจัดวาง</span></aside>';
   body=body.replace('</head>','<link rel="stylesheet" href="/css/components/table-preview-fonts.css"><link rel="stylesheet" href="/preview-site.css"></head>').replace('</body>',banner+'<script src="/student-id.js"></script><script src="/staff-layout.js"></script><script src="/mobile-account.js"></script><script src="/mobile-directory.js"></script><script type="module" src="/preview-site.js"></script></body>');type='text/html; charset=utf-8';
  }else if(pathname==='/preview-site.css'){body=await read('acceptance-site.css');type='text/css';}
  else if(scripts[pathname]){body=await read(scripts[pathname]);type='text/javascript';}
  else{
   const file=path.resolve(root,'.'+pathname);
   if(!file.startsWith(root+path.sep)||!/^\/(css|img|THSarabunNew|fonts\/table-preview)\//.test(pathname))throw Error('Not an asset');
   body=await readFile(file);type={'.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ttf':'font/ttf','.woff2':'font/woff2'}[path.extname(file)]||'application/octet-stream';
  }
  res.writeHead(200,{'Content-Type':type});res.end(req.method==='HEAD'?undefined:body);
 }catch{res.writeHead(404);res.end('Preview asset unavailable');}
}
