import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let projectRequests=0;
 page.on('request',request=>{if(new URL(request.url()).pathname.startsWith('/api'))projectRequests++;});
 await page.addInitScript(()=>{window.signerLoads=0;window.sgcuRuntimeConfig={loadRemoteConfig:async()=>{window.signerLoads++;}};});
 await page.goto('http://127.0.0.1:4175');
 assert.equal(projectRequests,0);assert.equal(await page.evaluate(()=>window.signerLoads),0);
 await page.locator('#projectHubEntryCode').fill('111111');await page.getByRole('button',{name:'เข้าใช้งาน',exact:true}).click();
 await page.getByText('รหัสไม่ถูกต้อง กรุณาลองอีกครั้ง',{exact:true}).waitFor();
 assert.equal(projectRequests,0);assert.equal(await page.evaluate(()=>window.signerLoads),0);
 // Documents remain available while projects are locked, including after an incorrect code.
 await page.getByRole('tab',{name:'เอกสารและผู้ลงนาม',exact:true}).click();
 await page.locator('#documentSignerSettingsForm').waitFor({state:'visible'});
 assert.equal(await page.locator('[data-project-hub-entry]').isVisible(),false);
 assert.equal(await page.evaluate(()=>window.sgcuProjectHub.unlocked),false);
 assert.equal(await page.evaluate(()=>window.signerLoads),1);assert.equal(projectRequests,0);
 await page.getByRole('tab',{name:'โครงการปี 2568',exact:true}).click();
 await page.locator('#projectHubEntryCode').waitFor({state:'visible'});assert.equal(projectRequests,0);
 const digits=page.locator('[data-project-hub-digit]');assert.equal(await digits.count(),6);
 await page.locator('#projectHubEntryCode').focus();await page.keyboard.type('002568');
 assert.deepEqual(await digits.evaluateAll(inputs=>inputs.map(input=>input.value)),['0','0','2','5','6','8']);
 await page.keyboard.press('Backspace');await page.keyboard.press('Backspace');
 assert.equal(await digits.nth(4).inputValue(),'');await page.keyboard.type('68');
 await page.locator('#projectHubEntryCode').evaluate(input=>{const data=new DataTransfer();data.setData('text','002568');input.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));});
 assert.deepEqual(await digits.evaluateAll(inputs=>inputs.map(input=>input.value)),['0','0','2','5','6','8']);
 for(const width of [1280,390]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
await page.getByRole('button',{name:'เข้าใช้งาน',exact:true}).click();
 await page.locator('[data-live-id="projects"] button').first().waitFor();assert.ok(projectRequests>0);
 await page.getByRole('tab',{name:'เอกสารและผู้ลงนาม',exact:true}).click();
 const form=page.locator('#documentSignerSettingsForm');await form.waitFor({state:'visible'});
 assert.equal(await page.locator('#documentSignerAcademicYear').inputValue(),'2568');
 await page.locator('#documentSignerTreasurerName').fill('ผู้ลงนามทดสอบ');await page.getByRole('tab',{name:'โครงการปี 2568',exact:true}).click();
 await page.getByRole('tab',{name:'เอกสารและผู้ลงนาม',exact:true}).click();assert.equal(await page.locator('#documentSignerTreasurerName').inputValue(),'ผู้ลงนามทดสอบ');
 await page.locator('#documentSignerSaveBtn').click();await page.getByText('บันทึกการตั้งค่าเอกสารปีการศึกษา 2568 เรียบร้อย',{exact:true}).waitFor();
 for(const width of [1280,390]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:`/tmp/project-hub-documents-${width}.png`});}
 // A head with document rights does not gain access to year-68 project API.
 const head=await browser.newPage();head.setDefaultTimeout(15000);let apiRequests=0;
 await head.route('http://127.0.0.1:4175/',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace("email:'tuwanon.kimchiang@gmail.com'","email:'other-head@example.com'")});});
 head.on('request',request=>{if(new URL(request.url()).pathname.startsWith('/api'))apiRequests++;});
 await head.goto('http://127.0.0.1:4175');assert.equal(apiRequests,0);await head.locator('#documentSignerSettingsForm').waitFor({state:'visible'});
 assert.equal(await head.locator('[data-project-hub-entry]').isVisible(),false);
 assert.equal(await head.getByRole('tab',{name:'โครงการปี 2568',exact:true}).count(),0);assert.equal(apiRequests,0);assert.ok(await head.locator('#documentSignerSaveBtn').isEnabled());
 await head.evaluate(()=>{staffAuthUser={role:'1'};window.sgcuAuth.auth.currentUser.email='6534324223@student.chula.ac.th';window.sgcuDocumentSigners.refreshPermissions();});
 assert.equal(await head.locator('#documentSignerSaveBtn').isEnabled(),false);
 assert.equal(await page.evaluate(()=>window.signerLoads),1);
 const beforeReload=projectRequests;await page.reload();await page.locator('#projectHubEntryCode').waitFor({state:'visible'});
 assert.equal(projectRequests,beforeReload);assert.equal(await page.evaluate(()=>window.signerLoads),0);
 assert.deepEqual(errors,[]);console.log('PASS: shared hub, signer draft preservation, mock save, responsive layout, document-only head has no project API access, signer write gating.');
}finally{await browser.close()}
