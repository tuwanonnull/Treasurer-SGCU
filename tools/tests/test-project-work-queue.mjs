import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();page.setDefaultTimeout(12000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const base=process.env.PROJECT_PREVIEW_URL||'http://127.0.0.1:4175';
 await page.goto(base+'/?records=2');await page.locator('[data-work-category="documents"]').waitFor();
 assert.equal(await page.locator('[data-work-category="documents"] strong').textContent(),'4');
 assert.equal(await page.locator('[data-work-category="closure"] strong').textContent(),'9');
 assert.equal(await page.locator('[data-work-category="revision"] strong').textContent(),'3');
 await page.locator('[data-work-category="documents"]').click();await page.waitForFunction(()=>document.querySelector('[data-live-id="matched"]').textContent==='4');
 assert.equal(await page.locator('.project-live-row').count(),4);assert.equal(await page.locator('[data-live-id="work-filter-label"]').textContent(),'เอกสารรอตรวจสอบ');
 await page.locator('[data-live-id="all-projects"]').click();await page.waitForFunction(()=>document.querySelector('[data-live-id="matched"]').textContent==='28');
 await page.locator('[data-work-category="closure"]').click();await page.waitForFunction(()=>document.querySelector('[data-live-id="matched"]').textContent==='9');
 await page.locator('[data-live-id="work-filter-clear"]').click();await page.waitForFunction(()=>document.querySelector('[data-live-id="matched"]').textContent==='28');
 await page.locator('[data-work-category="requests"]').click();await page.getByRole('heading',{name:'ไม่มีโครงการในหมวดงานนี้'}).waitFor();await page.locator('[data-live-id="work-filter-clear"]').click();
 for(const width of [1280,390,320]){await page.setViewportSize({width,height:900});for(const theme of ['light','dark']){await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);await page.locator('.project-live-charts').scrollIntoViewIfNeeded();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:`/tmp/project-work-${width}-${theme}.png`});}}
 await page.goto(base+'/?records=2&role=assistant');await page.locator('[data-work-category="documents"]').waitFor();assert.equal(await page.locator('[data-work-category="requests"]').count(),0);assert.equal(await page.locator('[data-work-category="documents"] strong').textContent(),'6');
 await page.goto(base+'/?records=2&role=secretary');await page.locator('[data-work-category="documents"]').waitFor();assert.equal(await page.locator('[data-work-category]').count(),1);
 // A result set larger than a page must be filtered before local pagination.
 await page.route('**/api-record/head?*',async route=>{const response=await route.fetch(),data=await response.json();for(const p of data.projects||[])p.statuses.AZ='เหรัญญิกตรวจสอบ';await route.fulfill({response,json:data});});
 await page.goto(base+'/?records=2');await page.locator('[data-work-category="documents"]').waitFor();assert.equal(await page.locator('[data-work-category="documents"] strong').textContent(),'28');await page.locator('[data-work-category="documents"]').click();await page.locator('[data-live-id="work-filter"]').waitFor();await page.locator('[data-live-id="next"]').click();await page.waitForFunction(()=>document.querySelector('[data-live-id="page"]').textContent==='หน้า 2 / 2');assert.equal(await page.locator('.project-live-row').count(),3);assert.equal(await page.locator('[data-work-category="documents"] strong').textContent(),'28');
 assert.deepEqual(errors,[]);console.log('PASS role-specific work counts, drilldown/reset, empty work category, pagination over 25 projects and mobile themes');
}finally{await browser.close();}
