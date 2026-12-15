import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();page.setDefaultTimeout(12000);
 await page.goto((process.env.PROJECT_PREVIEW_URL||'http://127.0.0.1:4175')+'/?records=2&project=PROJECT68%3A0&projectTab=05#project-live-staff');
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>window.copiedFollowup=text}}));
 const templates=page.locator('.project-record-follow-templates'),dialog=page.locator('dialog[open]');
 await templates.locator('.project-record-template-row').waitFor();assert.equal(await templates.locator('.project-record-template-row').count(),1);
 assert.match(await templates.textContent(),/เนื่องจากท่านได้จัด/);
 const original=await templates.locator('.project-record-template-row p').textContent();
 await templates.getByRole('button',{name:'คัดลอกข้อความติดตามส่งปิดโครงการ',exact:true}).click();assert.equal(await page.evaluate(()=>window.copiedFollowup),original);assert.ok(original.includes('\n\n'));assert.match(original,/ผู้ช่วยตัวอย่าง \(ผู้ช่วยเหรัญญิก\)/);
 async function follow(kind){await page.getByRole('button',{name:'＋ บันทึกการติดตาม',exact:true}).click();await dialog.getByLabel('ประเภทการติดตาม',{exact:true}).selectOption(kind);await dialog.getByRole('button',{name:'บันทึกการติดตาม',exact:true}).click();await dialog.waitFor({state:'hidden'});}
 await follow('closure');await templates.getByText(/ไปแล้วนั้น ปัจจุบันยังมิได้รับเอกสารดังกล่าว/).waitFor();
 await page.getByRole('button',{name:'แก้ไขข้อมูล',exact:true}).click();await dialog.getByLabel('สถานะปิดโครงการ',{exact:true}).selectOption('ชมรมรับเอกสารแก้ไข');
 await dialog.getByRole('button',{name:'ตรวจสอบก่อนบันทึก',exact:true}).click();await dialog.locator('.project-live-review h4').waitFor();await dialog.getByRole('button',{name:'ยืนยันบันทึก',exact:true}).click();await dialog.waitFor({state:'hidden'});
 await templates.getByText(/ให้แก้ไขไปแล้วนั้น/).waitFor();assert.equal(await templates.locator('.project-record-template-row').count(),1);
 await follow('revision');await templates.getByText(/อีกครั้ง เนื่องจากก่อนหน้านี้/).waitFor();
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('PASS: supplied copy text and newlines, assistant name, first/repeat closure and revision transitions, mobile wrapping');
}finally{await browser.close();}
