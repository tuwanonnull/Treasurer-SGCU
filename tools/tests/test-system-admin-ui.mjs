import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
const partial=await readFile(new URL('../../web/partials/system-admin-staff.html',import.meta.url),'utf8');
const panel=partial.slice(partial.indexOf('<section id="systemAdminPanel"'),partial.indexOf('</section>',partial.indexOf('<section id="systemAdminPanel"'))+10);
const script=await readFile(new URL('../../web/js/features/staff/app.system-admin.js',import.meta.url),'utf8');
const bridge=await readFile(new URL('../../web/js/integrations/app.system-admin-access.js',import.meta.url),'utf8');
const css=await readFile(new URL('../../dist/css/style.css',import.meta.url),'utf8');
const layout=await readFile(new URL('../../web/css/pages/staff-management-layout.css',import.meta.url),'utf8');
const fixture=`<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}\n${layout}</style><main style="padding:24px;max-width:900px;margin:auto">${panel}</main><script type="module">
${bridge}
let user={uid:'primary',email:'primary@example.com',emailVerified:true,getIdToken:async()=>user.uid};
const auth={currentUser:user,app:{options:{projectId:'demo-budget-meeting'}}};window.sgcuAuth={auth};
const listeners=new Map();let changeUser;let initialized=true,invitations=[],members=[{uid:'primary',email:'primary@example.com'}],hold=false,release;
const push=(path,data,cached=false)=>listeners.get(path)?.({exists:()=>data!==null,data:()=>data,metadata:{fromCache:cached}});
setupSystemAdminAccess({auth,db:{},doc:(_db,...p)=>p.join('/'),onAuthStateChanged:(_auth,fn)=>{changeUser=fn;fn(user)},onSnapshot:(path,options,next)=>{listeners.set(path,next);return()=>listeners.delete(path)}});
window.adminHarness={
 grant:(active,cached=false)=>push('systemAdminGrants/'+user.uid,{uid:user.uid,email:user.email,active},cached),
 switch:()=>{user={uid:'head',email:'head@example.com',emailVerified:true,getIdToken:async()=>user.uid};auth.currentUser=user;changeUser(user);push('systemAccess/status',{initialized:true});push('systemAdminGrants/head',null)},
 accept:()=>{members.push({uid:'backup@example.com',email:'backup@example.com'});invitations=[]},hold:()=>{hold=true},release:()=>{hold=false;release?.()},count:()=>members.length
};
window.fetch=async (_url,options)=>{
 const body=JSON.parse(options.body);if(hold)await new Promise(resolve=>release=resolve);
 if(body.action==='history')return {ok:true,json:async()=>({events:[{id:'audit-1',action:'invite',actorEmail:'primary@example.com',targetEmail:'backup@example.com',at:'2026-12-07T01:00:00Z'}],nextCursor:body.cursor?null:'audit-1'})};
 if(body.action==='invite')invitations.push({invitationId:'test',email:body.email});
 if(body.action==='cancelInvite')invitations=[];
 if(body.action==='revoke')members=members.filter(m=>m.email!==body.email);
 return {ok:true,json:async()=>({initialized,members,invitations})};
};
push('systemAccess/status',{initialized:true});window.adminHarness.grant(true);
</script><script defer src="/admin.js"></script></html>`;
const server=http.createServer((req,res)=>{res.setHeader('Content-Type',req.url==='/admin.js'?'text/javascript':'text/html');res.end(req.url==='/admin.js'?script:fixture);});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1100,height:850}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(`http://127.0.0.1:${server.address().port}`);
 await page.waitForFunction(()=>document.getElementById('systemAdminPanel').getAttribute('aria-busy')==='false' && document.getElementById('systemAdminMembers').childElementCount>0);
 assert.equal(await page.getByRole('button',{name:'ถอนตำแหน่งแอดมินของ primary@example.com'}).isDisabled(),true);
 await page.getByText('แสดง 1 รายการ',{exact:true}).waitFor();
 await page.getByRole('button',{name:'โหลดประวัติเพิ่ม',exact:true}).click();
 await page.getByText('แสดง 1 รายการ · ครบแล้ว',{exact:true}).waitFor();
 assert.equal(await page.locator('#systemAdminHistoryEvents li').count(),1);
 await page.locator('#systemAdminInviteToggle').click();
 await page.getByLabel('อีเมลบัญชีที่ต้องการเชิญ').fill('backup@example.com');
 await page.getByRole('button',{name:'เชิญแอดมินระบบ',exact:true}).click();
 await page.getByRole('button',{name:'ยกเลิกคำเชิญของ backup@example.com'}).waitFor();
 assert.equal(await page.locator('#systemAdminMembers li').count(),1,'Invitation must not grant membership');
 await page.getByRole('button',{name:'ยกเลิกคำเชิญของ backup@example.com'}).click();
 assert.equal(await page.locator('#systemAdminInvitations li').count(),0);
 await page.locator('#systemAdminInviteToggle').click();
 await page.getByLabel('อีเมลบัญชีที่ต้องการเชิญ').fill('backup@example.com');
 await page.getByRole('button',{name:'เชิญแอดมินระบบ',exact:true}).click();
 await page.evaluate(()=>window.adminHarness.accept());
 await page.getByRole('button',{name:'รีเฟรชรายชื่อ'}).click();
 await page.getByRole('button',{name:'ถอนตำแหน่งแอดมินของ backup@example.com'}).waitFor();
 assert.equal(await page.getByRole('button',{name:'ถอนตำแหน่งแอดมินของ primary@example.com'}).isEnabled(),true);
 await mkdir('.local/system-admin-qa',{recursive:true});await page.screenshot({path:'.local/system-admin-qa/desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:'.local/system-admin-qa/mobile.png',fullPage:true});
 await page.getByRole('button',{name:'ถอนตำแหน่งแอดมินของ backup@example.com'}).click();
 await page.waitForFunction(()=>window.adminHarness.count()===1);
 await page.evaluate(()=>window.adminHarness.grant(false));
 assert.equal(await page.locator('#systemAdminForm').isVisible(),false);
 assert.equal(await page.locator('#systemAdminHistoryEvents li').count(),0);
 assert.equal(await page.locator('#systemAdminMembers li').count(),0);
 await page.evaluate(()=>window.adminHarness.grant(true));
 await page.waitForFunction(()=>document.getElementById('systemAdminPanel').getAttribute('aria-busy')==='false' && document.getElementById('systemAdminMembers').childElementCount>0);
 await page.evaluate(()=>window.adminHarness.grant(true,true));
 assert.equal(await page.locator('#systemAdminForm').isVisible(),false,'cached grant must fail closed');
 await page.evaluate(()=>window.adminHarness.grant(true));
 await page.waitForFunction(()=>document.getElementById('systemAdminPanel').getAttribute('aria-busy')==='false' && document.getElementById('systemAdminMembers').childElementCount>0);
 await page.evaluate(()=>window.adminHarness.hold());await page.locator('#systemAdminHistoryRefresh').click();
 await page.evaluate(()=>{window.adminHarness.switch();window.adminHarness.release()});
 await page.waitForFunction(()=>document.getElementById('systemAdminMessage').textContent.includes('เฉพาะแอดมินระบบ'));
 assert.equal(await page.locator('#systemAdminMembers li').count(),0,'late response cannot leak old account list');
 assert.equal(await page.locator('#systemAdminForm').isVisible(),false);
 assert.deepEqual(errors,[]);console.log('Admin UI: add, revoke, last-admin guard, live revocation, offline permissions, account switch, desktop and mobile passed.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
