import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const base=process.env.PROJECT_PREVIEW_URL||'http://127.0.0.1:4175';
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[];
async function newPage(){
 const page=await browser.newPage({viewport:{width:1280,height:900}});page.setDefaultTimeout(15000);
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('https://fonts.googleapis.com/**',route=>route.abort());
 await page.route('**/js/features/project/app.project-hub.js',async route=>{
  const response=await route.fetch();await route.fulfill({response,body:'window.sgcuSystemAdminAccess={isAdmin:()=>true};\n'+await response.text()});
 });
 return page;
}
const ui=(page,id)=>page.locator(`[data-live-id="${id}"]`);
async function unlock(page){
 await page.locator('[data-project-hub-digit]').first().fill('002568');
 await page.locator('[data-project-hub-entry] button').click();
 await page.waitForFunction(()=>document.querySelector('[data-page="project-live-staff"]').getAttribute('aria-busy')==='false');
}
try{
 for(const version of [1,2]){
  const page=await newPage();await page.goto(base+(version===2?'/?entry=1&records=2':'/?entry=1'));
  await unlock(page);
  await ui(page,'group').selectOption('ชมรมฝ่ายกีฬา');
  await page.waitForFunction(expected=>document.querySelector('[data-live-id="matched"]').textContent===expected,version===2?'8':'14');
  const opener=ui(page,'projects').locator('button').last();await opener.scrollIntoViewIfNeeded();
  const scroll=await page.evaluate(()=>scrollY),projectId=await opener.getAttribute('data-project-id');
  await opener.click();const detail=ui(page,'modal');await detail.waitFor({state:'visible'});
  assert.equal(await detail.evaluate(el=>el.tagName),'SECTION');
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.equal(await ui(page,'search').isVisible(),false);
  assert.equal(new URL(page.url()).searchParams.get('project'),projectId);
  assert.equal(await detail.getByRole('heading',{level:1}).evaluate(el=>el===document.activeElement),true);
  await detail.getByRole('tab',{name:'ข้อมูลและการอนุมัติ',exact:true}).focus();await page.keyboard.press('ArrowDown');
  assert.equal(await detail.getByRole('tab',{name:'โอนงบประมาณ',exact:true}).getAttribute('aria-selected'),'true');
  await detail.getByRole('tab',{name:'ปิดโครงการ',exact:true}).click();
  assert.equal(new URL(page.url()).searchParams.get('projectTab'),'05');
  assert.equal(await detail.locator('details.project-live-follow-up').count(),0);
  const directURL=page.url();
  await ui(page,'modal-close').click();await detail.waitFor({state:'hidden'});
  assert.equal(await ui(page,'group').inputValue(),'ชมรมฝ่ายกีฬา');
  assert.equal(await opener.evaluate(el=>el===document.activeElement),true);
  assert.ok(Math.abs(await page.evaluate(()=>scrollY)-scroll)<3,'list scroll restored');
  await page.goForward();await detail.getByRole('tab',{name:'ปิดโครงการ',exact:true}).waitFor();
  assert.equal(await detail.getByRole('tab',{name:'ปิดโครงการ',exact:true}).getAttribute('aria-selected'),'true');
  await page.waitForFunction(()=>document.querySelector('[data-page="project-live-staff"]').getAttribute('aria-busy')==='false');
  if(version===2){
   const draftName='ทดสอบหน้าโครงการ '+Date.now();
   await detail.getByRole('tab',{name:'ข้อมูลและการอนุมัติ',exact:true}).click();
   await detail.getByRole('button',{name:'แก้ไขข้อมูล',exact:true}).click();
   const name=detail.getByLabel('ชื่อโครงการ',{exact:true});await name.fill(draftName);
   await detail.getByRole('button',{name:'ปิดหน้าต่างแก้ไข',exact:true}).click();
   page.once('dialog',dialog=>dialog.dismiss());await ui(page,'modal-close').click();
   await detail.getByRole('button',{name:'แก้ไขข้อมูล',exact:true}).click();
   assert.equal(await name.inputValue(),draftName);
   page.once('dialog',dialog=>dialog.dismiss());await page.goBack();
   await page.waitForFunction(id=>new URL(location.href).searchParams.get('project')===id,projectId);
   assert.equal(await name.inputValue(),draftName);
   // Saving still uses the existing server preview and commit workflow.
   await detail.getByRole('button',{name:'ตรวจสอบก่อนบันทึก',exact:true}).click();
   await detail.locator('.project-live-review h4').waitFor();
   await detail.getByRole('button',{name:'ยืนยันบันทึก',exact:true}).click();
   await name.waitFor({state:'hidden'});
   await detail.getByRole('heading',{level:1,name:draftName}).waitFor();
  }
  for(const width of [1280,768,390,320]){
   await page.setViewportSize({width,height:900});
   await page.waitForFunction(expected=>document.querySelector('[data-live-id="modal"] [role="tablist"]').getAttribute('aria-orientation')===expected,'horizontal');
   assert.equal(await detail.locator('.project-detail-summary .card').count(),4);
   assert.equal(await ui(page,'modal-body').locator('.project-live-detail-metrics').count(),0);
   for(const title of ['ข้อมูลและการอนุมัติ','โอนงบประมาณ','ยืมรองจ่าย','ปิดโครงการ']){
    await detail.getByRole('tab',{name:title,exact:true}).click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal page overflow');
    assert.equal(await detail.evaluate(el=>getComputedStyle(el).maxHeight),'none');
    const panel=detail.getByRole('tabpanel',{name:title,exact:true});
    assert.equal(await panel.locator(':scope > header h3').count(),1,'one shared section heading');
    assert.ok(await panel.locator('.project-record-groups .modal-item-label').count()>0,'shared detail field layout');
    if(version===1&&width<=760){
     const titleBox=await panel.locator(':scope > header > .modal-section-header').boundingBox();
     const actionsBox=await panel.locator(':scope > header > .project-live-section-actions').boundingBox();
     assert.ok(actionsBox.y>=titleBox.y+titleBox.height-1,'legacy actions do not squeeze mobile heading');
    }
   }
   await detail.getByRole('tab',{name:'ข้อมูลและการอนุมัติ',exact:true}).click();
   await page.screenshot({path:`/tmp/project-page-v${version}-${width}.png`,animations:'disabled',fullPage:true});
   const edit=version===2?detail.getByRole('button',{name:'แก้ไขข้อมูล',exact:true}):detail.getByRole('button',{name:'แก้ยอดงบอนุมัติ',exact:true});
   await edit.click();const dialog=detail.locator('dialog[open]');await dialog.waitFor();
   assert.equal(await dialog.evaluate(el=>el.contains(document.activeElement)),true,'focus moves into modal');
   assert.equal(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth),true,'form fits modal width');
   if(version===2)assert.equal(await detail.locator('.project-record-panel:not([hidden]) .project-record-groups').isVisible(),true,'read-only information remains behind modal');
   await page.screenshot({path:`/tmp/project-edit-v${version}-${width}.png`,animations:'disabled'});
   await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
   assert.equal(await edit.evaluate(el=>el===document.activeElement),true,'closing restores edit button focus');

  }
  const direct=await newPage();const staleCodeURL=new URL(directURL);staleCodeURL.searchParams.set('projectCode','old-project-code');await direct.goto(staleCodeURL.href);
  assert.equal(await ui(direct,'modal').isVisible(),false,'deep link does not bypass entry gate');
  await unlock(direct);await ui(direct,'modal').getByRole('tab',{name:'ปิดโครงการ',exact:true}).waitFor();
  assert.equal(await ui(direct,'modal').getByRole('tab',{name:'ปิดโครงการ',exact:true}).getAttribute('aria-selected'),'true');
  await direct.reload();assert.equal(await ui(direct,'modal').isVisible(),false);await unlock(direct);await ui(direct,'modal').getByRole('tab',{name:'ปิดโครงการ',exact:true}).waitFor();
  await ui(direct,'modal-close').click();await ui(direct,'modal').waitFor({state:'hidden'});
  assert.equal(new URL(direct.url()).searchParams.has('project'),false);
  await direct.close();await page.close();
 }
 // A completed approval may disappear from the pending filter while its detail stays open.
 const secretary=await newPage();await secretary.goto(base+'/?entry=1&records=2&role=secretary');await unlock(secretary);
 await ui(secretary,'projects').locator('button').first().click();let detail=ui(secretary,'modal');
 await detail.getByRole('button',{name:'แก้ไขข้อมูล',exact:true}).click();
 const amount=detail.getByLabel('งบอนุมัติ',{exact:true});await amount.fill(String(Number(await amount.inputValue())+1));
 await detail.getByRole('tabpanel').getByLabel('เหตุผล',{exact:true}).fill('ทดสอบการอนุมัติในหน้ารายละเอียด');
 await detail.getByRole('button',{name:'ตรวจสอบก่อนบันทึก',exact:true}).click();
 await detail.locator('.project-live-review h4').waitFor();
 await detail.getByRole('button',{name:'ส่งให้เหรัญญิกตรวจสอบ',exact:true}).click();
 await detail.getByRole('heading',{name:'คำขอรอเหรัญญิกตรวจสอบ'}).waitFor();await secretary.close();
 const head=await newPage();await head.goto(base+'/?entry=1&records=2');await unlock(head);
 await ui(head,'pending-only').click();await head.waitForFunction(()=>document.querySelector('[data-live-id="matched"]').textContent==='1');
 await ui(head,'projects').locator('button').first().click();detail=ui(head,'modal');
 await detail.getByRole('button',{name:'อนุมัติคำขอ',exact:true}).click();
 await detail.locator('.project-record-pending').waitFor({state:'detached'});
 assert.ok(await detail.isVisible());await ui(head,'modal-close').click();await ui(head,'empty').waitFor();await head.close();
 const missing=await newPage();await missing.goto(base+'/?entry=1&records=2&project=missing&projectCode=missing#project-live-staff');await unlock(missing);
 await ui(missing,'modal-message').getByText('ไม่พบโครงการนี้ หรือบัญชีของคุณไม่มีสิทธิ์เข้าถึง',{exact:true}).waitFor();
 assert.ok(await ui(missing,'detail-retry').isVisible());await ui(missing,'modal-close').click();await ui(missing,'search').waitFor();await missing.close();
 const denied=await newPage();
 await denied.route('**/api-record/head?**',async route=>{
  if(new URL(route.request().url()).searchParams.get('q'))await route.fulfill({status:403,json:{error:'ไม่มีสิทธิ์เข้าถึงโครงการ'}});
  else await route.continue();
 });
 await denied.goto(base+'/?entry=1&records=2&project=PROJECT68:27&projectCode=SGCU68-028#project-live-staff');await unlock(denied);
 await ui(denied,'message').getByText('ไม่มีสิทธิ์เข้าถึงโครงการ',{exact:true}).waitFor();
 assert.equal(await ui(denied,'modal').isVisible(),false);assert.equal(await ui(denied,'data').isVisible(),false);await denied.close();
 assert.deepEqual(errors,[]);
 console.log('PASS: full-page v1/v2 details, list filters/scroll/focus, back/forward, gated deep links, saved edits, unsaved-back protection, missing records and responsive tabs');
}finally{await browser.close();}
