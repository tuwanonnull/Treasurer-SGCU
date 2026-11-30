import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
const browser=await chromium.launch({headless:true});
try {
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.PROJECT_DESIGN_URL||'http://127.0.0.1:4176');
 await page.locator('#projectTableBody .project-row').first().waitFor();
 await page.evaluate(()=>document.fonts.ready);
 assert.ok(await page.evaluate(()=>document.fonts.check('400 14px Kanit') && [...document.fonts].some(font=>font.family==='Kanit' && font.status==='loaded')), 'Preview loads Kanit rather than a fallback');
 assert.equal(await page.locator('.project-row').count(),48);
 assert.equal(await page.locator('#approvedProjects').textContent(),'32');
 assert.equal(await page.locator('.project-status-ratio').count(),0);
 assert.equal(await page.locator('.project-list-header').count(),1);
 await page.selectOption('#yearSelect','2569');await page.selectOption('#orgSelect','ชมรมกีฬา');await page.fill('#projectSearchInput','กีฬา');
 assert.ok(await page.locator('.project-row').count()<48);
 await page.click('#projectSearchClear');assert.equal(await page.locator('.project-row').count(),48);assert.equal(await page.inputValue('#yearSelect'),'all');
 await page.locator('.project-row').first().click();assert.ok(await page.locator('#detail').isVisible());await page.keyboard.press('Escape');
 await fs.mkdir('.local',{recursive:true});await page.screenshot({path:'.local/project-status-design-desktop.png',fullPage:true});
 for(const width of [390,768]){
  await page.setViewportSize({width,height:900});
  assert.ok(await page.locator('.project-row').first().evaluate(el=>{
   const sheet=document.querySelector('link[href="/css/pages/project-status-design.css"]');
   const actual=getComputedStyle(el).display;sheet.disabled=true;
   const original=getComputedStyle(el).display;sheet.disabled=false;
   return actual===original;
  }), 'Header/footer styles preserve the original mobile row layout');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow at ${width}`);
 }
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'.local/project-status-design-mobile.png',fullPage:true});
 await page.selectOption('#sample','empty');assert.ok(await page.locator('.list-empty-state').isVisible());assert.equal(await page.locator('#tableCaption').textContent(),'ทั้งหมด 0 โครงการ');
 await page.selectOption('#sample','loading');assert.equal(await page.locator('#projectTableArea').getAttribute('aria-busy'),'true');assert.ok(await page.locator('#projectTableSkeleton').isVisible());
 await page.selectOption('#sample','many');await page.selectOption('#theme','dark');await page.waitForTimeout(600);await page.screenshot({path:'.local/project-status-design-dark.png',fullPage:true});
 assert.deepEqual(errors,[]);console.log('Project status design: original summaries/table, updated header/footer, filters/reset, detail, mobile, empty/loading and dark theme passed.');
} finally {await browser.close();}
