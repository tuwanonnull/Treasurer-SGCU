import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();page.setDefaultTimeout(12000);
 await page.goto((process.env.PROJECT_PREVIEW_URL||'http://127.0.0.1:4175')+'/?records=2&project=PROJECT68%3A0&projectTab=04#project-live-staff');
 const trail=page.getByRole('navigation',{name:'เส้นทางโครงการ'}),current=trail.locator('[aria-current="page"]');
 await page.getByRole('tab',{name:'ยืมรองจ่าย',exact:true}).waitFor();
 const projectName=await page.locator('[data-live-id="modal-title"]').textContent();
 assert.ok(projectName);
 assert.deepEqual(await trail.locator('ol > li').allTextContents(),['โครงการ','จัดการโครงการ',projectName]);
 assert.equal(await trail.getByRole('link').count(),1);
 assert.equal(await trail.locator('ol > li').count(),3);
 for(const title of ['ข้อมูลและการอนุมัติ','โอนงบประมาณ','ยืมรองจ่าย','ปิดโครงการ']){
  await page.getByRole('tab',{name:title,exact:true}).click();assert.equal(await current.textContent(),projectName);
  assert.equal(await page.locator('[role="tabpanel"]:visible .modal-section-icon').count(),1);
  assert.equal(await page.locator('[role="tabpanel"]:visible > header .modal-section-icon').count(),1);
 }
 await page.getByRole('tab',{name:'ข้อมูลและการอนุมัติ',exact:true}).click();assert.equal(await current.textContent(),projectName);assert.equal(new URL(page.url()).searchParams.get('projectTab'),'01');
 await page.getByRole('tab',{name:'ข้อมูลและการอนุมัติ',exact:true}).focus();await page.keyboard.press('ArrowRight');assert.equal(await current.textContent(),projectName);assert.equal(await page.getByRole('tab',{name:'โอนงบประมาณ',exact:true}).getAttribute('aria-selected'),'true');
 for(const theme of ['light','dark']){await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);for(const width of [1280,390,320]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}}
 await page.screenshot({path:'/tmp/project-breadcrumb-mobile.png',fullPage:true});
 await page.getByRole('tab',{name:'ข้อมูลและการอนุมัติ',exact:true}).click();await page.getByRole('button',{name:'แก้ไขข้อมูล',exact:true}).click();await page.locator('dialog[open]').getByLabel('ชื่อโครงการ',{exact:true}).fill('ค่าร่าง breadcrumb');await page.getByRole('button',{name:'ปิดหน้าต่างแก้ไข',exact:true}).click();
 page.once('dialog',d=>d.dismiss());await trail.getByRole('link',{name:'จัดการโครงการ',exact:true}).click();assert.equal(await page.locator('[data-live-id="modal"]').isVisible(),true);
 page.once('dialog',d=>d.accept());await trail.getByRole('link',{name:'จัดการโครงการ',exact:true}).click();await page.locator('[data-live-id="modal"]').waitFor({state:'hidden'});assert.equal(new URL(page.url()).searchParams.has('project'),false);
 console.log('PASS: one primary icon per section, three-level project breadcrumb stable across tab and keyboard navigation, responsive layout and unsaved navigation guard');
}finally{await browser.close();}
