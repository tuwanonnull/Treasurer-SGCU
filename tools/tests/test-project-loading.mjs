import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const base=process.env.PROJECT_PREVIEW_URL || 'http://127.0.0.1:4175';
const browser=await chromium.launch();
try {
 for(const width of [1280,390]) {
  const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  let release,fail=false;
  await page.route('**/api-record/head?*',async route=>{
   await new Promise(resolve=>{release=resolve;});
   if(fail) await route.fulfill({status:503,json:{error:'โหลดไม่ได้ กรุณาลองใหม่'}});
   else await route.continue();
  });
  await page.goto(base+'/?records=2');
  const skeleton=page.locator('[data-live-id="list-skeleton"]');
  await skeleton.waitFor();
  assert.equal(await page.locator('[data-live-id="message"]').textContent(),'');
  assert.equal(await page.locator('[data-live-id="loading-status"]').textContent(),'กำลังโหลดโครงการ…');
  assert.equal(await page.locator('[data-live-id="data"]').isVisible(),false);
  assert.equal(await skeleton.locator('.project-loading-row').count(),5);
  assert.equal(await skeleton.locator('button,input,a').count(),0);
  assert.equal(await skeleton.locator('.staff-request-skeleton-line').first().evaluate(el=>getComputedStyle(el).animationName),'none');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  // The list and chart may issue separate reads; release each as it arrives.
  const drain=setInterval(()=>{const resolve=release;release=null;resolve?.();},30);
  try {
   await page.locator('.project-live-row').first().waitFor();
   await page.waitForFunction(()=>document.querySelector('.page-view').getAttribute('aria-busy')==='false');
   await skeleton.waitFor({state:'hidden'});
   await page.waitForFunction(()=>document.querySelector('[data-work-category]'));
  } finally { clearInterval(drain); }
  const rows=await page.locator('[data-live-id="projects"]').textContent();
  await page.locator('[data-live-id="list-refresh"]').click();
  await page.waitForFunction(()=>document.querySelector('[data-live-id="data"]').getAttribute('aria-busy')==='true');
  assert.equal(await skeleton.isVisible(),false);
  assert.equal(await page.locator('[data-live-id="projects"]').textContent(),rows);
  fail=true;release();release=null;
  await page.waitForFunction(()=>document.querySelector('[data-live-id="message"]').textContent.includes('โหลดไม่ได้'));
  assert.equal(await page.locator('[data-live-id="projects"]').textContent(),rows);
  assert.equal(await page.locator('[data-live-id="data"]').getAttribute('aria-busy'),'false');
  await page.reload();await skeleton.waitFor();
  release();release=null;
  await skeleton.waitFor({state:'hidden'});
  assert.equal(await page.locator('[data-live-id="data"]').isVisible(),false);
  assert.match(await page.locator('[data-live-id="message"]').textContent(),/โหลดไม่ได้/);
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('Project loading: desktop/mobile skeleton, reduced motion, preserved refresh rows, initial and refresh failures passed.');
} finally {await browser.close();}
