import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.goto((process.env.PROJECT_PREVIEW_URL||'http://127.0.0.1:4175')+'/?records=2&project=PROJECT68%3A0#project-live-staff');
 const detail=page.locator('[data-live-id="modal"]'),dialog=page.locator('dialog[open]');
 for(const theme of ['light','dark']){
  await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
  for(const viewport of [{width:390,height:844},{width:320,height:650},{width:390,height:430}]){
   await page.setViewportSize(viewport);
   for(const title of ['ข้อมูลและการอนุมัติ','โอนงบประมาณ','ยืมรองจ่าย','ปิดโครงการ']){
    await detail.getByRole('tab',{name:title,exact:true}).click();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const edit=detail.getByRole('button',{name:'แก้ไขข้อมูล',exact:true});await edit.click();
    assert.equal(await dialog.locator('.project-live-editors').evaluate(el=>el.scrollTop),0,'sheet opens at start of form');
    const bounds=await dialog.boundingBox();assert.ok(Math.abs(bounds.y+bounds.height-viewport.height)<2,'sheet sits at bottom');assert.equal(bounds.width,viewport.width);assert.ok(bounds.height<=viewport.height*.94+1);
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
    const close=dialog.getByRole('button',{name:'ปิดหน้าต่างแก้ไข',exact:true});assert.ok((await close.boundingBox()).y>=0);
    await dialog.locator('.project-live-editors').evaluate(el=>el.scrollTop=el.scrollHeight);
    const footer=await dialog.locator('.project-live-form-footer').boundingBox();assert.ok(footer.y>=bounds.y&&footer.y+footer.height<=viewport.height+1,'actions stay within sheet');
    await close.click();await dialog.waitFor({state:'hidden'});assert.equal(await edit.evaluate(el=>el===document.activeElement),true);
   }
   assert.equal(await detail.locator(':scope > .modal-header').evaluate(el=>getComputedStyle(el).position),'static','page header does not float over summary');
   assert.equal(await detail.locator('[data-live-id="detail-status"]').evaluate(el=>getComputedStyle(el).borderTopWidth),'0px');
  }
  await page.setViewportSize({width:390,height:844});await detail.getByRole('tab',{name:'ข้อมูลและการอนุมัติ',exact:true}).click();await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:`/tmp/project-mobile-${theme}.png`,fullPage:true});
  await detail.getByRole('button',{name:'แก้ไขข้อมูล',exact:true}).click();await page.screenshot({path:`/tmp/project-sheet-${theme}.png`});await page.keyboard.press('Escape');
 }
 await page.setViewportSize({width:1280,height:900});await detail.getByRole('button',{name:'แก้ไขข้อมูล',exact:true}).click();const desktop=await dialog.boundingBox();assert.ok(desktop.x>0&&desktop.width<1280,'desktop keeps centered modal');
 console.log('PASS: bottom sheets across sections/themes and narrow/short screens, visible actions, close/focus, borderless badge, desktop modal');
}finally{await browser.close();}
