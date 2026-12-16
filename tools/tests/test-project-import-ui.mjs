import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {chromium} from '@playwright/test';
const dir=await mkdtemp(join(tmpdir(),'project-import-'));execFileSync('python3',['tools/tests/project-import-fixtures.py',dir,'-'+Date.now()]);
const browser=await chromium.launch();
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:4175/?records=2&role=admin');
 const host=page.locator('[data-live-id="import"]'),message=host.locator('[data-import="message"]'),save=host.locator('[data-import="save"]');
 await host.waitFor({state:'visible'});
 async function upload(path){await host.locator('input[type="file"]').setInputFiles(path);await page.waitForFunction(()=>document.querySelector('[data-import="message"]').textContent.includes('เลือกชีต'));}
 async function check(){await host.getByRole('button',{name:'ตรวจข้อมูลก่อนนำเข้า',exact:true}).click();}
 await upload(join(dir,'projects.csv'));await check();await save.waitFor({state:'visible'});assert.match(await message.innerText(),/ตรวจผ่าน 100/);assert.equal(await host.locator('tbody tr').count(),100);
 for(const theme of ['light','dark'])for(const width of [1280,390]){
  await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);await page.setViewportSize({width,height:950});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  if(theme==='dark')assert.notEqual(await host.locator('tbody tr').nth(1).evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(249, 250, 251)');
  await host.screenshot({path:`/tmp/project-import-${theme}-${width}.png`});
 }
 await host.locator('[data-import="reason"]').fill('ทดสอบนำเข้า 100 รายการ');page.once('dialog',dialog=>dialog.accept());await save.click();
 try{await page.waitForFunction(()=>document.querySelector('[data-import="message"]').textContent.includes('นำเข้าสำเร็จ 100'));}catch(error){throw new Error('Import result: '+await message.innerText(),{cause:error});}
 await upload(join(dir,'projects.csv'));await check();await page.waitForFunction(()=>document.querySelector('[data-import="message"]').textContent.includes('จุดที่ต้องแก้'));assert.equal(await save.isVisible(),false);assert.match(await host.innerText(),/รหัสนี้มีอยู่แล้วในระบบ/);
 await upload(join(dir,'projects.xlsx'));await host.locator('[data-import="sheet"]').selectOption({label:'โครงการ'});await check();await save.waitFor({state:'visible'});
 const preview=await host.locator('tbody').innerText();assert.match(preview,/0001-XLSX/);assert.match(preview,/https:\/\/example.com\/project/);assert.match(preview,/1250.00/);assert.match(await host.innerText(),/ใช้ค่าที่บันทึกล่าสุด/);
 await host.locator('[data-import="reason"]').fill('ทดสอบ Excel');page.once('dialog',dialog=>dialog.accept());await save.click();await page.waitForFunction(()=>document.querySelector('[data-import="message"]').textContent.includes('นำเข้าสำเร็จ 1 รายการ'));
 await page.goto('http://127.0.0.1:4175/?records=2&role=head&theme=dark');await host.waitFor({state:'visible'});assert.equal(await page.locator('[data-live-id="admin"]').isVisible(),false);
 await host.locator('input[type="file"]').setInputFiles({name:'head.csv',mimeType:'text/csv',buffer:Buffer.from('B,C,D,E,F,G,H,I,J,K,L,M,N,O\nHEAD-'+Date.now()+',โครงการเหรัญญิก,,,,,,,,,,,,1000\n')});
 await page.waitForFunction(()=>document.querySelector('[data-import="message"]').textContent.includes('เลือกชีต'));await check();await save.waitFor({state:'visible'});
 await host.locator('[data-import="reason"]').fill('เหรัญญิกนำเข้าโครงการ');page.once('dialog',dialog=>dialog.accept());await save.click();await page.waitForFunction(()=>document.querySelector('[data-import="message"]').textContent.includes('นำเข้าสำเร็จ 1 รายการ'));
 assert.equal(await host.locator('textarea').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(24, 24, 24)');
 for(const role of ['secretary','assistant']){await page.goto('http://127.0.0.1:4175/?records=2&role='+role);await page.locator('[data-live-id="projects"] button').first().waitFor();assert.equal(await host.isVisible(),false);}
 assert.deepEqual(errors,[]);console.log('PASS browser: CSV 100 creates, duplicate blocked, XLSX, both themes/mobile, head import with dark styles, admin-only panel hidden from head, other roles denied');
}finally{await browser.close();await rm(dir,{recursive:true,force:true});}
