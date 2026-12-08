import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(process.env.YEAR_PREVIEW_URL||'http://127.0.0.1:4198/');
 await page.locator('#academicYearValue').fill('2569');await page.locator('#academicYearLoad').click();
 await expect(page.locator('#academicYearStatus')).toContainText('ยังไม่เตรียมข้อมูล');
 await expect(page.locator('#academicYearSave')).toBeDisabled();
 assert.equal(await page.locator('#academicYearForm input,#academicYearForm select').count(),0);
 await page.locator('#academicYearEditSigners').click();
 // Preview dispatches the same page activation event as the production router.
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('sgcu:page-active',{detail:{page:'project-live-staff'}})));
 await expect(page.locator('#documentSignerAcademicYear')).toHaveValue('2569');
 await expect(page.locator('#documentSignerSettingsMessage')).toContainText('ยังไม่มีผู้ลงนามของปี 2569');
 for(const [id,value] of Object.entries({documentSignerViceRectorName:'รองอธิการบดีทดสอบ',documentSignerTreasurerName:'เหรัญญิกทดสอบ',documentSignerTreasurerPhone:'0812345678',documentSignerPresidentName:'นายกทดสอบ'}))await page.locator('#'+id).fill(value);
 await page.locator('label').filter({has:page.locator('input[value="สภานิสิต"]')}).click();
 await page.locator('#documentSignerSaveBtn').click();await expect(page.locator('#documentSignerSettingsMessage')).toContainText('บันทึกผู้ลงนามปี 2569 แล้ว');
 await page.locator('#academicYearLoad').click();await expect(page.locator('#academicYearSigners')).toContainText('เหรัญญิกทดสอบ');
 await page.locator('#academicYearSave').click();await expect(page.locator('#academicYearStatus')).toContainText('บันทึกข้อมูลเตรียมเปิดปีแล้ว');
 await expect(page.locator('#academicYearOpen')).toBeDisabled();await page.locator('#academicYearReviewed').check();await expect(page.locator('#academicYearOpen')).toBeEnabled();
 await page.locator('#documentSignerTreasurerName').fill('ชื่อใหม่');await page.locator('#documentSignerSaveBtn').click();await expect(page.locator('#academicYearStatus')).toContainText('ผู้ลงนามเปลี่ยนแล้ว');
 await page.locator('#academicYearLoad').click();await expect(page.locator('#academicYearSigners')).toContainText('ชื่อใหม่');await expect(page.locator('#academicYearReviewed')).toBeDisabled();
 await page.locator('#academicYearSave').click();await expect(page.locator('#academicYearReviewed')).toBeEnabled();
 await page.locator('#testActor').selectOption('head68');await page.locator('#academicYearLoad').click();await expect(page.locator('#academicYearStatus')).toContainText('ดูข้อมูลได้');await expect(page.locator('#academicYearSave')).toBeDisabled();
 await page.locator('#testActor').selectOption('head69');await page.locator('#academicYearLoad').click();await expect(page.locator('#academicYearReviewed')).toBeEnabled();
 await page.locator('#academicYearReviewed').check();await page.locator('#academicYearOpen').click();await expect(page.locator('#academicYearStatus')).toContainText('เปิดปีแล้ว');await expect(page.locator('#academicYearSave')).toBeDisabled();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);
 await page.screenshot({path:'.local/annual-access-release/single-signers-mobile.png',fullPage:true});
 console.log('Single-source year UI: no duplicate fields, correct-year link, missing settings, document edits invalidate review, annual authority and reviewed opening passed.');
}finally{await browser.close()}
