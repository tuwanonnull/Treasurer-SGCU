import {chromium,expect} from '@playwright/test';
import {readFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const source=await readFile('web/js/features/staff/app.staff-access.parts/direct-assignment.js.inc','utf8');
const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:1280,height:844},reducedMotion:'reduce'});
 await page.route('http://localhost:4378/',route=>route.fulfill({contentType:'text/html',body:'<html></html>'}));
 await page.goto('http://localhost:4378');
 const staff=await readFile('web/partials/staff-approval.html','utf8');
 const header=staff.slice(staff.indexOf('<div id="staffManagementHeaderActions"'),staff.indexOf('<div id="staffApprovalStaffSection"'));
 const admin=await readFile('web/partials/system-admin-staff.html','utf8');
 await page.setContent(header+'<p id="staffApprovalMessage"></p>'+admin);
 await page.evaluate(()=>{document.querySelector('[data-page="system-admin-staff"]').classList.add('active');document.getElementById('systemAdminInviteToggle').hidden=false});
 for(const file of ['dist/css/style.css','web/css/components/theme-preview.css','web/css/pages/staff-account-review.css','web/css/pages/staff-management-layout.css'])await page.addStyleTag({content:await readFile(file,'utf8')});
 await page.evaluate(source=>{
  window.canManageStaff=false;
  const isSuperStaff=()=>window.canManageStaff,readCurrentUser=()=>({uid:'admin'}),getCurrentAcademicYearBE=()=>2569,getStaffPageLabel=id=>id==='borrow-assets-staff'?'จัดการยืมอุปกรณ์':id;
  const currentPositionCatalog=[{id:'assistant',name:'ผู้ช่วยเหรัญญิก',allowedPages:['borrow-assets-staff']}];
  const approvalMessageEl=document.getElementById('staffApprovalMessage'),setMessage=(el,text)=>el.textContent=text;
  window.sgcuAuth={auth:{currentUser:{uid:'admin',getIdToken:async()=> 'token'},app:{options:{projectId:'demo'}}}};
  window.calls=[];window.fail=true;
  window.fetch=async(url,options)=>{window.calls.push(JSON.parse(options.body));return {ok:!window.fail,json:async()=>window.fail?{error:'ไม่มีสิทธิ์จัดการปีนี้'}:{code:'SGCU69.10.01.04-001'}}};
  eval(source);
 },source);
 await expect(page.locator('#staffDirectAssignmentOpen')).toBeHidden();
 await page.evaluate(()=>{window.canManageStaff=true;window.dispatchEvent(new CustomEvent('sgcu:system-admin-updated'))});
 await expect(page.locator('#staffDirectAssignmentOpen')).toBeVisible();
 for(const width of [390,1280]){
  await page.setViewportSize({width,height:900});
  await expect(page.locator('#systemAdminInviteToggle')).toBeVisible();
  if(width<=840)await expect(page.locator('#staffDirectAssignmentOpen')).toBeHidden();
  else await expect(page.locator('#staffDirectAssignmentOpen')).toBeVisible();
  const styles=await page.locator('#staffDirectAssignmentOpen,#systemAdminInviteToggle').evaluateAll(elements=>elements.map(el=>{const c=getComputedStyle(el);return ['backgroundColor','color','borderRadius','padding','fontSize','fontWeight','lineHeight','minHeight','boxShadow'].map(k=>c[k])}));
  assert.deepEqual(styles[0],styles[1],'Staff and admin actions must use the same computed style');
 }
 await page.evaluate(()=>{window.canManageStaff=false;window.dispatchEvent(new CustomEvent('sgcu:system-admin-updated'))});
 await expect(page.locator('#staffDirectAssignmentOpen')).toBeHidden();
 await page.evaluate(()=>{window.canManageStaff=true;window.dispatchEvent(new CustomEvent('sgcu:system-admin-updated'))});
 await page.locator('#staffDirectAssignmentOpen').click();
 await page.locator('#staffDirectEmail').fill('member@example.com');
 await page.locator('#staffDirectPosition').selectOption('assistant');
 await expect(page.locator('#staffDirectPermissions')).toContainText('จัดการยืมอุปกรณ์');
 await mkdir('.local/staff-direct-ui',{recursive:true});
 for(const width of [390,1280]){
  await page.setViewportSize({width,height:900});
  const modal=page.locator('#staffDirectAssignmentDialog');
  assert(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth),'Modal must not overflow horizontally');
  await expect(page.locator('#staffDirectSubmit')).toBeInViewport();
  await page.screenshot({path:'.local/staff-direct-ui/modal-'+width+'.png'});
 }
 await page.mouse.click(8,8);
 await expect(page.locator('#staffDirectAssignmentDialog')).not.toBeVisible();
 await page.locator('#staffDirectAssignmentOpen').click();
 await page.locator('#staffDirectAccountHeading').click();
 await expect(page.locator('#staffDirectAssignmentDialog')).toBeVisible();
 await page.locator('#staffDirectDismiss').click();
 await expect(page.locator('#staffDirectAssignmentOpen')).toBeFocused();
 await page.locator('#staffDirectAssignmentOpen').click();
 await page.locator('#staffDirectEmail').fill('member@example.com');
 await page.locator('#staffDirectPosition').selectOption('assistant');
 await page.getByRole('button',{name:'เพิ่มตำแหน่ง',exact:true}).click();
 await expect(page.locator('#staffDirectFeedback')).toContainText('ไม่มีสิทธิ์');
 await page.evaluate(()=>window.fail=false);
 await page.getByRole('button',{name:'เพิ่มตำแหน่ง',exact:true}).click();
 await expect(page.locator('#staffDirectAssignmentDialog')).not.toBeVisible();
 const calls=await page.evaluate(()=>window.calls);assert.equal(calls.length,2);assert.equal(calls[0].requestId,calls[1].requestId);assert.equal(calls[1].academicYear,'2569');
 await expect(page.locator('#staffApprovalMessage')).toContainText('member@example.com');
 console.log('Direct staff form: selection, permission preview, server rejection, retry identity and success passed');
}finally{await browser.close()}
