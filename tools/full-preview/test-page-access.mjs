import {chromium,expect} from '@playwright/test';
const browser=await chromium.launch();
try{
const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>console.log('ERROR',e.message));
await page.goto('http://127.0.0.1:4288/');await page.waitForFunction(()=>document.getElementById('fullPreviewStatus')?.textContent.includes('แอดมิน ·'));
if(await page.locator('#newsModal').getAttribute('aria-hidden')==='false')await page.locator('#newsModal .modal-close').click();
if(await page.locator('#globalConsentModal').getAttribute('aria-hidden')==='false'){await page.locator('#globalConsentRules').check();await page.locator('#globalConsentPdpa').check();await page.locator('#globalConsentConfirm').click();}
await page.locator('#fullPreviewPage').selectOption('staff-approval');await page.locator('#staffManagementPositionTab').click();
await expect(page.locator('.live-pages-group')).toHaveCount(5);
await expect(page.locator('[data-role="page-checkbox"][value="content-management-staff"]')).toHaveCount(0);
await expect(page.locator('[data-role="page-checkbox"]')).toHaveCount(15);
await page.getByText('เลือกทุกหน้า',{exact:true}).click({timeout:5000});
await expect(page.locator('.live-pages-count')).toHaveText('เลือกแล้ว 15 จาก 15 หน้า');
await expect(page.locator('[data-role="page-checkbox"]:checked')).toHaveCount(15);
await page.getByRole('checkbox',{name:'ภาพรวมโครงการ',exact:true}).uncheck();
await expect(page.locator('.live-pages-count')).toHaveText('เลือกแล้ว 14 จาก 15 หน้า');
if(!await page.locator('[data-role="all-page-checkbox"]').evaluate(el=>el.indeterminate))throw Error('Partial selection must be visible');
await page.getByText('เลือกทุกหน้า',{exact:true}).click();
await expect(page.locator('[data-role="page-checkbox"]:checked')).toHaveCount(15);
await page.getByText('เลือกทุกหน้า',{exact:true}).click();
await expect(page.locator('.live-pages-count')).toHaveText('เลือกแล้ว 0 จาก 15 หน้า');
for(const width of [320,390]){
 await page.setViewportSize({width,height:850});
 await page.getByText('เลือกทุกหน้า',{exact:true}).click();
 await expect(page.locator('[data-role="page-checkbox"]:checked')).toHaveCount(15);
 await page.getByText('เลือกทุกหน้า',{exact:true}).click();
 await expect(page.locator('[data-role="page-checkbox"]:checked')).toHaveCount(0);
}
console.log('Full-site page access: select all, clear all, partial selection, counts and mobile passed.');
}finally{await browser.close()}
