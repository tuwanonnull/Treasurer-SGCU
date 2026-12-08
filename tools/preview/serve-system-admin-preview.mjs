import http from 'node:http';
import { readFile } from 'node:fs/promises';
const read = file => readFile(new URL('../../' + file, import.meta.url), 'utf8');
async function html() {
 const partial=await read('web/partials/staff-approval.html');
 const adminSource=await read('web/partials/system-admin-staff.html');
 const start=adminSource.indexOf('<section id="systemAdminPanel"');
 const panel=adminSource.slice(start,adminSource.indexOf('</section>',start)+10);
 const page=partial.indexOf('data-page="staff-approval"');
 const headerStart=partial.indexOf('<div class="page-header-flex">',page);
 const headerEnd=partial.indexOf('<div id="staffApprovalStaffSection">',headerStart);
 const login=await read('web/partials/login.html');
 const inviteStart=login.indexOf('<button id="adminInviteOpen"');
 const invite=login.slice(inviteStart,login.indexOf('</button>',inviteStart)+9)+login.slice(login.indexOf('<dialog id="adminInvitePanel"'),login.indexOf('</dialog>',login.indexOf('<dialog id="adminInvitePanel"'))+9);
 const template=await read('tools/preview/system-admin-preview.html');
 return template.replace('{{STYLE}}',(await read('dist/css/style.css'))+'\n'+(await read('web/css/pages/staff-management-layout.css')))
  .replace('{{STAFF_HEADER}}','<div class="page-header-flex"><div><h1 class="page-title">แอดมินระบบ</h1><p class="page-subtitle">ผู้ใช้งาน → แอดมินระบบ · สิทธิ์ทุกปีการศึกษา</p></div><div hidden><button id="staffManagementPeopleTab">แอดมินระบบ</button><button id="staffManagementPositionTab">ส่วนอื่น</button></div></div>').replace('{{PANEL}}',invite+panel);
}
const scripts={'/invite.js':'web/js/integrations/app.admin-invitations.js','/preview.js':'tools/preview/system-admin-preview.js','/admin.js':'web/js/features/staff/app.system-admin.js','/bridge.mjs':'web/js/integrations/app.system-admin-access.js'};
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Security-Policy',"default-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'self' data:");
 try {
  const path=new URL(req.url,'http://localhost').pathname;
  if(!['GET','HEAD'].includes(req.method)||path!=='/'&&!scripts[path]){res.writeHead(404);return res.end('Not found')}
  const body=path==='/'?await html():await read(scripts[path]);
  res.setHeader('Content-Type',(path==='/'?'text/html':'text/javascript')+'; charset=utf-8');res.end(req.method==='HEAD'?'':body);
 }catch{res.writeHead(500);res.end('Preview unavailable. Run npm run build first.');}
});
server.listen(Number(process.env.PORT||4196),'127.0.0.1',()=>console.log('Guided admin preview: http://127.0.0.1:'+(process.env.PORT||4196)+'/'));
