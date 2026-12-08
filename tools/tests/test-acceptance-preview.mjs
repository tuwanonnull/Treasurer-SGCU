import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1400,height:1000}}),errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{const url=new URL(r.url());if(['http:','https:'].includes(url.protocol)&&url.hostname!=='127.0.0.1')external.push(url.origin)});
 await page.goto('http://127.0.0.1:4300/acceptance');
 await expect(page.locator('#modules button')).toHaveCount(5);
 await expect(page.locator('#progress')).toContainText('ผ่าน 0 / 5');
 const preview=page.frameLocator('#preview');
 await expect(preview.locator('#previewStaffMode')).toBeVisible();
 await page.locator('[data-id="staff"]').click();await expect(preview.locator('#actor')).toBeVisible();
 await page.locator('[data-id="years"]').click();await preview.locator('#academicYearValue').fill('2569');await preview.locator('#academicYearLoad').click();
 await expect(preview.locator('#academicYearSave')).toBeDisabled();await preview.locator('#academicYearEditSigners').click();
 await expect(preview.locator('#documentSignerAcademicYear')).toHaveValue('2569');
 await expect(preview.locator('#documentSignerSettingsMessage')).toContainText('ยังไม่มีผู้ลงนามของปี 2569');
 await preview.locator('#previewReturnYear').click();
 page.once('dialog',dialog=>dialog.accept());await preview.locator('#previewResetYear').click();await expect(preview.locator('#academicYearStatus')).toContainText('เลือกปีแล้วโหลดข้อมูล');
 await page.locator('[data-id="borrow"]').click();await expect(preview.locator('#title')).toContainText('จัดการปีตัวเอง');
 await page.locator('[data-id="budget"]').click();await expect(preview.locator('#actor')).toBeVisible();
 await page.locator('#result').selectOption('issue');await page.locator('#notes').fill('ตัวอย่างหมายเหตุทดสอบ');await page.reload();
 await page.locator('[data-id="budget"]').click();await expect(page.locator('#notes')).toHaveValue('ตัวอย่างหมายเหตุทดสอบ');await expect(page.locator('#summary')).toContainText('พบปัญหา');
 page.on('dialog',dialog=>dialog.accept());await page.locator('#clear').click();await expect(page.locator('#notes')).toHaveValue('');await expect(page.locator('#progress')).toContainText('ผ่าน 0 / 5');
 await page.screenshot({path:'.local/annual-access-release/acceptance-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:'.local/annual-access-release/acceptance-mobile.png',fullPage:true});
 assert.deepEqual(errors,[]);assert.deepEqual(external,[],'Acceptance preview must not contact production or external hosts');
 console.log('Acceptance hub: five working modules, correct-year navigation, notes persistence/reset, mobile layout and no external network requests passed.');
}finally{await browser.close()}
