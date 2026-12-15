import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const page=await browser.newPage();page.setDefaultTimeout(12000);
 const base=process.env.PROJECT_PREVIEW_URL||'http://127.0.0.1:4175';
 await page.goto(base+'/?records=2&project=PROJECT68%3A0#project-live-staff');
 const edit=()=>page.getByRole('button',{name:'แก้ไขข้อมูล',exact:true}),dialog=()=>page.locator('dialog[open]');
 await edit().click();
 assert.deepEqual(await dialog().locator('select[name="F"],select[name="E"]').evaluateAll(els=>els.map(el=>el.name)),['F','E']);
 assert.equal(await dialog().getByLabel('ลิงก์เอกสาร',{exact:true}).first().inputValue(),'https://example.com/project-original');
 const initial=await dialog().locator('[name="D"]').inputValue();assert.equal(initial,'https://example.com/project-original');
 for(const [type,title,path]of [['date-change','เลื่อนเป็น 15 ธันวาคม','date'],['purchase-change','รายการจัดซื้อฉบับปรับปรุง','purchase'],['other','เอกสารแนบเพิ่มเติม','other']]){
  await dialog().getByRole('button',{name:'＋ เพิ่มลิงก์เอกสาร',exact:true}).click();
  const row=dialog().locator('.project-record-link-row').last();await row.getByLabel('ประเภทเอกสาร',{exact:true}).selectOption(type);await row.getByLabel('ชื่อเอกสาร',{exact:true}).fill(title);await row.getByLabel('ลิงก์เอกสาร',{exact:true}).fill('https://example.com/'+path);
 }
 await page.keyboard.press('Escape');await edit().click();assert.equal(await dialog().locator('.project-record-link-row').count(),4);
 const url=dialog().getByLabel('ลิงก์เอกสาร',{exact:true}).last();await url.fill('javascript:alert(1)');assert.equal(await url.evaluate(el=>el.checkValidity()),false);await url.fill('https://example.com/other');
 await page.setViewportSize({width:390,height:900});assert.ok(await dialog().evaluate(el=>el.scrollWidth<=el.clientWidth));await page.screenshot({path:'/tmp/project-document-links-mobile.png'});
 await dialog().getByRole('button',{name:'ตรวจสอบก่อนบันทึก',exact:true}).click();await dialog().locator('.project-live-review h4').waitFor();
 assert.ok((await dialog().locator('.project-live-review').textContent()).includes('ไฟล์เปลี่ยนวันจัด'));
 await dialog().getByRole('button',{name:'ยืนยันบันทึก',exact:true}).click();await dialog().waitFor({state:'hidden'});
 assert.equal(await page.locator('.project-record-document-links a').count(),4);
 await page.reload();await edit().click();assert.equal(await dialog().locator('.project-record-link-row').count(),4);
 await dialog().locator('.project-record-link-row').last().getByRole('button',{name:'ลบลิงก์',exact:true}).click();
 await dialog().getByRole('button',{name:'ตรวจสอบก่อนบันทึก',exact:true}).click();await dialog().locator('.project-live-review h4').waitFor();await dialog().getByRole('button',{name:'ยืนยันบันทึก',exact:true}).click();await dialog().waitFor({state:'hidden'});
 assert.equal(await page.locator('.project-record-document-links a').count(),3);
 const secretary=await browser.newPage();await secretary.goto(base+'/?records=2&role=secretary&project=PROJECT68%3A0#project-live-staff');await secretary.getByRole('button',{name:'แก้ไขข้อมูล',exact:true}).click();
 const sec=secretary.locator('dialog[open]');await sec.getByLabel('ชื่อเอกสาร',{exact:true}).first().fill('ฉบับเสนอแก้ไข');
 await sec.getByRole('button',{name:'ตรวจสอบก่อนบันทึก',exact:true}).click();await sec.locator('.project-live-review h4').waitFor();await sec.getByRole('button',{name:'ส่งให้เหรัญญิกตรวจสอบ',exact:true}).click();await secretary.locator('.project-record-pending').waitFor();
 await page.reload();await page.getByRole('button',{name:'อนุมัติคำขอ',exact:true}).click();await page.locator('.project-record-pending').waitFor({state:'detached'});
 assert.ok((await page.locator('.project-record-document-links a').first().textContent()).includes('ฉบับเสนอแก้ไข'));
 console.log('PASS: group before organization, legacy URL, add/remove typed links, drafts, invalid URLs, mobile, persistence and approval');
}finally{await browser.close();}
