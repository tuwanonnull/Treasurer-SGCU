import {chromium,expect} from '@playwright/test';
import {readFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.setContent(await readFile('web/partials/staff-approval.html','utf8'));
 for(const file of ['dist/css/style.css','web/css/pages/staff-management-layout.css'])await page.addStyleTag({content:await readFile(file,'utf8')});
 await page.evaluate(()=>{
  const $=id=>document.getElementById(id);
  document.querySelector('[data-page="staff-approval"]').classList.add('active');
  $('staffPositionSettingsView').hidden=true;$('staffDirectAssignmentOpen').hidden=false;
  window.addCalls=0;window.selectionCalls=0;
  $('staffDirectAssignmentOpen').onclick=()=>window.addCalls++;
  $('staffApprovalSelectionToggleBtn').onclick=()=>{window.selectionCalls++;$('staffApprovalSelectionToggleBtn').setAttribute('aria-pressed','true')};
 });
 await page.addScriptTag({content:await readFile('web/js/features/staff/app.staff-management-layout.js','utf8')});
 await page.evaluate(()=>window.dispatchEvent(new Event('DOMContentLoaded')));
 await expect(page.locator('.staff-live-nav [data-action="add"]')).toBeVisible();
 await expect(page.locator('#staffManagementHeaderActions')).toBeHidden();
 await expect(page.locator('#staffApprovalPendingPanel #staffApprovalSelectionToggleBtn')).toBeVisible();
 await page.locator('.staff-live-nav [data-action="add"]').click();assert.equal(await page.evaluate(()=>addCalls),1);
 await page.locator('#staffApprovalSelectionToggleBtn').click();assert.equal(await page.evaluate(()=>selectionCalls),1);
 await page.evaluate(()=>document.getElementById('staffDirectAssignmentOpen').hidden=true);
 await expect(page.locator('.staff-live-nav [data-action="add"]')).toBeDisabled();
 await page.evaluate(()=>document.getElementById('staffDirectAssignmentOpen').hidden=false);
 await expect(page.locator('.staff-live-nav [data-action="add"]')).toBeEnabled();
 await mkdir('.local/system-admin-qa',{recursive:true});
 for(const width of [320,390]){
  await page.setViewportSize({width,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await expect(page.locator('#staffApprovalSelectionToggleBtn')).toBeVisible();
  await page.screenshot({path:'.local/system-admin-qa/staff-mobile-actions-'+width+'.png'});
 }
 assert.deepEqual(errors,[]);
 console.log('Mobile staff actions: bottom add, in-panel selection, permission updates and 320/390px layout passed.');
}finally{await browser.close()}
