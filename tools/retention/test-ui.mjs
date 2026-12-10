import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage();
 await page.setContent(await readFile('web/partials/account-work.html','utf8')+await readFile('web/partials/system-admin-staff.html','utf8'));
 await page.evaluate(()=>{
  window.calls=[];window.sgcuSystemAdminAccess={isAdmin:()=>true};
  window.sgcuAuth={auth:{app:{options:{projectId:'demo-retention'}},currentUser:{uid:'owner',email:'owner@example.com',getIdToken:async()=> 'token'}}};
  const at=Date.parse('2026-12-10T00:00:00+07:00');
  window.fetch=async(url,options)=>{
   const input=JSON.parse(options.body);window.calls.push(input);
   let data={ok:true};
   if(input.action==='notices')data={items:[{id:'a'.repeat(64),email:'owner@example.com',positionCode:'SGCU68.10.01.04-001',academicYear:'2568',expiresAt:{_seconds:at/1000},deleteAt:{_seconds:(at+30*86400000)/1000},stage:'warning',canApprove:true}]};
   if(input.action==='status')data={config:{mode:'preview',legacyStartedAt:{_seconds:at/1000}},lastRun:{at:{_seconds:at/1000},deleted:0,failed:0,candidates:4}};
   if(input.action==='history')data={items:[],cursor:null};
   if(input.action==='preview')data={items:[{id:'request-1',state:'delete',deleteAt:at,reason:'retention-15-months'}],note:'ตรวจซ้ำก่อนลบ',cursor:null};
   return {ok:true,json:async()=>data};
  };
 });
 await page.addScriptTag({content:await readFile('web/js/features/staff/app.retention.js','utf8')});
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('sgcu:page-active',{detail:{page:'account-work'}})));
 await page.getByRole('button',{name:'ขอต่ออายุ',exact:true}).click();
 await page.getByRole('button',{name:'อนุมัติต่ออายุ 1 ปี',exact:true}).click();
 assert.ok(await page.evaluate(()=>calls.some(c=>c.action==='renew'&&c.expectedExpiresAt===Date.parse('2026-12-10T00:00:00+07:00'))));
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('sgcu:page-active',{detail:{page:'system-admin-staff'}})));
 await page.getByRole('button',{name:'ดูรายการและกำหนดลบ'}).click();
 await page.waitForFunction(()=>document.getElementById('retentionPreviewList').textContent.includes('request-1'));
 assert.match(await page.locator('#retentionPreviewList').innerText(),/2569/);
 await page.locator('#retentionHoldPath').fill('request-1');
 await page.locator('#retentionHoldForm button[type="submit"]').click();
 assert.ok(await page.evaluate(()=>calls.some(c=>c.action==='hold'&&c.path==='borrowAssetRequests/request-1'&&c.hold)));
 await page.evaluate(()=>{window.sgcuAuth.auth.currentUser=null;window.dispatchEvent(new CustomEvent('sgcu:auth-state',{detail:{isAuthenticated:false}}));});
 assert.equal(await page.locator('#retentionNotices').isVisible(),false);
 assert.equal(await page.locator('#retentionAdmin').isVisible(),false);
 assert.equal(await page.locator('#retentionPreviewList').innerText(),'');
 console.log('Retention UI passed: reminders, owner request, approver action, date formatting, preview, hold and logout cleanup.');
}finally{await browser.close();}
