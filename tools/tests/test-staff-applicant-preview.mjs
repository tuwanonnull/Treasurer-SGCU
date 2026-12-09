import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
const browser=await chromium.launch();
try {
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:4300/?previewStaff=1&previewApply=1#login');
 await expect(page.locator('#staffApplicationModal')).toHaveClass(/show/);
 await expect(page.locator('#staffApplicationProfileHint')).toContainText('backup@example.com');
 await expect(page.locator('#staffApplicationLevel')).toBeDisabled();
 await page.locator('#staffApplicationDivision').selectOption('0');await page.locator('#staffApplicationLevel').selectOption('ผู้ช่วยเหรัญญิก');
 await expect(page.locator('#staffApplicationResolvedPosition')).toHaveValue('ผู้ช่วยเหรัญญิก');
 await page.locator('#staffApplicationAcademicYear').fill('2568');
 await page.screenshot({path:'.local/system-admin-qa/staff-apply-desktop.png'});
 await page.setViewportSize({width:390,height:844});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await expect(page.locator('#staffApplicationMyTableBody .list-empty-state')).toBeVisible();
 await page.screenshot({path:'.local/system-admin-qa/staff-apply-mobile.png'});
 await page.locator('#staffApplicationSubmitBtn').click();
 await expect(page.locator('#staffApplicationMessage')).toBeEmpty();await expect(page.locator('#staffApplicationMyTableBody')).toContainText('รออนุมัติ');await expect(page.locator('#staffApplicationSubmitBtn')).toBeDisabled();
 await expect(page.locator('#staffApplicationMyTableBody')).toContainText('2568');
 await page.locator('#staffApplicationModalClose').click();
 await page.getByRole('button',{name:'2. ตรวจคำขอ',exact:true}).click();
 await page.locator('#staffApprovalPendingBody tr').filter({hasText:'backup@example.com'}).getByRole('button').click();
 await expect(page.locator('#previewStaffYear')).toHaveValue('2568');await expect(page.locator('#previewStaffYear')).toBeDisabled();
 await page.locator('#previewStaffApprove').click();await page.locator('#previewStaffConfirm').click();
 await page.getByRole('button',{name:'3. ดูผลคำขอ',exact:true}).click();await expect(page.locator('#staffApplicationMyTableBody')).toContainText('อนุมัติแล้ว');
 assert.deepEqual(errors,[]);console.log('Applicant preview: selection, explicit year, submission, duplicate guard, admin approval and applicant status at mobile width passed');
} finally {await browser.close();}
