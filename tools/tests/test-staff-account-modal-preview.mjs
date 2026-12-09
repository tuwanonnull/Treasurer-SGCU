import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
 await page.goto('http://127.0.0.1:4300/?previewStaff=1&previewStaffMany=1#staff-approval');
 await page.locator('#staffApprovalPendingBody tr').filter({hasText:'staff11@example.com'}).first().getByRole('button').click();
 await expect(page.locator('#previewStaffStatus')).toHaveCount(0);await expect(page.locator('#previewStaffDetail > .preview-staff-status-footer')).toHaveCount(0);
 const roster=page.locator('.preview-staff-workspace .representative-person');await expect(roster).toHaveCount(10);
 const geometry=await roster.first().evaluate(el=>{const row=el.querySelector('.preview-staff-record-meta').getBoundingClientRect(),badge=el.querySelector('.badge').getBoundingClientRect();return {right:Math.abs(row.right-badge.right),bottom:Math.abs(row.bottom-badge.bottom)}});assert(geometry.right<2&&geometry.bottom<2);
 await page.screenshot({path:'.local/system-admin-qa/staff-account-modal-desktop.png'});
 await page.locator('[data-assignment-id="11"]').click();await expect(page.locator('#previewStaffDetailTitle')).toHaveText('รายละเอียดผู้ปฏิบัติงาน');await expect(page.locator('#previewStaffYear')).toHaveValue('2568');
 await page.setViewportSize({width:390,height:844});
 await page.locator('[data-assignment-id="107"]').click();
 const offset=await page.locator('.preview-staff-workspace .representative-roster-list').evaluate(el=>el.scrollLeft);
 assert(offset>0);await page.locator('[data-assignment-id="107"]').click();
 assert.equal(await page.locator('.preview-staff-workspace .representative-roster-list').evaluate(el=>el.scrollLeft),offset);
 assert(await page.locator('#previewStaffDetail').evaluate(el=>el.scrollWidth<=el.clientWidth));
 await page.screenshot({path:'.local/system-admin-qa/staff-account-modal-mobile.png'});
 console.log('Account modal: ten assignments, pending/current selection, year context, mobile overflow and preserved roster scroll passed');
}finally{await browser.close()}
