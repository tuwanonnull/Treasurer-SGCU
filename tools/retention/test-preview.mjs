import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const base=process.env.RETENTION_PREVIEW_URL||'http://127.0.0.1:4287';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base);
 await page.getByText('การเก็บรักษาข้อมูลและต่ออายุสตาฟ',{exact:true}).waitFor();
 await page.waitForFunction(()=>document.getElementById('retentionAdminStatus').textContent.includes('ตรวจสอบอย่างเดียว'));
 await page.goto(base+'/work');
 await page.locator('#request-list [data-detail^="retention-normal-"]').click();
 await page.getByRole('button',{name:'ขอต่ออายุ',exact:true}).click();
 await page.locator('.retention-badge').filter({hasText:'รออนุมัติต่ออายุ'}).waitFor();
 await page.getByRole('button',{name:'ปิดรายละเอียดการต่ออายุ'}).click();
 await page.locator('nav a[href="#login"]').click();
 assert.equal(await page.locator('[data-page="login"] #retentionNotices').count(),0);
 await page.locator('#lab-role').selectOption('head68');
 await page.locator('nav a[href="#staff-approval"]').click();
 await page.locator('#previewRenewalQueue button').filter({hasText:'member@example.com'}).click();
 await page.getByRole('button',{name:'อนุมัติต่ออายุ 1 ปี',exact:true}).waitFor();
 await page.getByRole('button',{name:'ปิดรายละเอียดการต่ออายุ'}).click();
 await page.locator('#lab-role').selectOption('head69');
 await page.waitForFunction(()=>document.getElementById('retentionNotices').hidden);
 assert.deepEqual(errors,[]);
 console.log('Preview verified: live page, admin mode, owner renewal request, same-year approval and different-year exclusion.');
}finally{
 await browser.close();
 const response=await fetch(base+'/api/lab',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reset'})});assert.equal(response.status,200);
}
