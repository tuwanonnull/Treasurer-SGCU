import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const base='http://127.0.0.1:4286';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base);
 await page.getByText('การเก็บรักษาข้อมูลและต่ออายุสตาฟ',{exact:true}).waitFor();
 await page.waitForFunction(()=>document.getElementById('retentionAdminStatus').textContent.includes('ตรวจสอบอย่างเดียว'));
 await page.locator('#lab-role').selectOption('member');
 await page.getByRole('button',{name:'ขอต่ออายุ',exact:true}).click();
 await page.getByText('ส่งคำขอต่ออายุแล้ว',{exact:true}).waitFor();
 await page.locator('#lab-role').selectOption('head68');
 await page.locator('#retentionNoticeList li').filter({hasText:'member@example.com'}).getByRole('button',{name:'อนุมัติต่ออายุ 1 ปี',exact:true}).waitFor();
 await page.locator('#lab-role').selectOption('head69');
 await page.waitForFunction(()=>document.getElementById('retentionNotices').hidden);
 assert.deepEqual(errors,[]);
 console.log('Preview verified: live page, admin mode, owner renewal request, same-year approval and different-year exclusion.');
}finally{
 await browser.close();
 const response=await fetch(base+'/api/lab',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reset'})});assert.equal(response.status,200);
}
