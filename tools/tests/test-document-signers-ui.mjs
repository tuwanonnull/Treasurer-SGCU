import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.YEAR_PREVIEW_URL||'http://127.0.0.1:4199/');
 await page.locator('#documentSignerSettingsMessage').filter({hasText:'ปี 2568'}).waitFor();
 assert.equal(await page.locator('#documentSignerSaveBtn').isDisabled(),true);
 await page.locator('#documentSignerAcademicYear').fill('2569');await page.locator('#documentSignerAcademicYear').press('Tab');
 await page.locator('#documentSignerSettingsMessage').filter({hasText:'กำลังแสดงผู้ลงนามปี 2569'}).waitFor();
 assert.equal(await page.locator('#documentSignerTreasurerName').inputValue(),'แก้ชื่อเหรัญญิก');
 await page.locator('#documentSignerTreasurerName').fill('แก้ชื่อหลังเปิดปี');await page.locator('#documentSignerSaveBtn').click();
 await page.getByText('บันทึกผู้ลงนามปี 2569 แล้ว',{exact:true}).waitFor();
 await page.locator('#testActor').selectOption('head68');await page.locator('#documentSignerSettingsMessage').filter({hasText:'ดูได้อย่างเดียว'}).waitFor();
 assert.equal(await page.locator('#documentSignerSaveBtn').isDisabled(),true);
 await page.locator('#testActor').selectOption('admin');await page.getByText('กำลังแสดงผู้ลงนามปี 2569',{exact:true}).waitFor();
 assert.equal(await page.locator('#documentSignerSaveBtn').isEnabled(),true);
 await page.locator('#documentSignerAcademicYear').fill('2570');await page.locator('#documentSignerAcademicYear').press('Tab');
 await page.locator('#documentSignerSettingsMessage').filter({hasText:'ยังไม่มีผู้ลงนามของปี 2570'}).waitFor();
 assert.equal(await page.locator('#documentSignerTreasurerName').inputValue(),'');
 await page.locator('#testActor').selectOption('staff');await page.locator('#documentSignerSettingsMessage').filter({hasText:'ดูได้อย่างเดียว'}).waitFor();
 assert.equal(await page.locator('#documentSignerSaveBtn').isDisabled(),true);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errors,[]);console.log('Signer UI: published year values, own-year save, other-year read-only, system admin access, no cross-year defaults and mobile passed.');
}finally{await browser.close()}
