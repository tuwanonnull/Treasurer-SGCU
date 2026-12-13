import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { readFile, mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../../', import.meta.url));
const screenshots=process.argv.includes('--screenshots');
const browser=await chromium.launch();
try {
 const page=await browser.newPage();
 await page.route('**/*', route=>route.fulfill({body:'<!doctype html><html><body></body></html>',contentType:'text/html'}));
 await page.goto('http://sgcu.local');
 await page.setContent((await readFile(root+'dist/index.html','utf8')).replace(/<script\b[^]*?<\/script>/g,'').replace(/<link\b[^>]*>/g,''));
 await page.evaluate(()=>{const section=document.querySelector('[data-page="system-data-staff"].page-view');section.classList.add('active');section.querySelectorAll('.section-appear').forEach(el=>el.classList.add('section-visible'));const main=document.createElement('main');main.className='main';main.append(section);document.body.replaceChildren(main);});
 await page.addStyleTag({content:await readFile(root+'dist/css/style.css','utf8')});
 await page.addStyleTag({content:await readFile(root+'dist/css/components/theme-preview.css','utf8')});
 await page.evaluate(()=>{
  window.SGCU_APP_CONFIG={};window.sgcuSystemAdminAccess={isAdmin:()=>true};
  window.sgcuAuth={auth:{currentUser:{email:'admin@example.test'}},onAuthStateChanged(){}};
  window.sgcuRuntimeConfigReady=Promise.resolve({});
  window.sgcuFirestore={db:{},doc:(_,p,id)=>p,collection:(_,p)=>p,getDoc:async()=>({exists:()=>true,data:()=>({status:'active'})}),getDocs:async p=>{if(p==='newsItems')throw {code:'permission-denied',message:'Missing or insufficient permissions.'};if(p==='downloadDocuments')throw {code:'unavailable',message:'The service is unavailable.'};return {size:1}}};
 });
 await page.addScriptTag({content:await readFile(root+'web/js/features/staff/app.health-check.js','utf8')});
 await page.evaluate(()=>window.sgcuHealthCheck.run());
 assert.match(await page.locator('.system-health-overview').textContent(),/รายการที่ต้องตรวจต่อ/);
 assert.equal(await page.locator('#systemHealthTableBody details, #systemHealthTableBody summary').count(),0);
 assert.equal(await page.locator('.system-health-category-heading').count(),5);
 const groups=await page.locator('.system-health-group').evaluateAll(groups=>groups.map(group=>({title:group.querySelector('.system-health-category-heading').textContent, names:[...group.querySelectorAll('.system-health-result-name')].map(el=>el.textContent), count:group.querySelector('.system-health-category-count').textContent})));
 assert.match(groups[1].title,/เนื้อหาเว็บไซต์/);
 assert.deepEqual(groups[1].names,['เอกสารการเงิน','ข่าวสาร','ทะเบียนองค์กร']);
 assert.equal(groups[1].count,'ตรวจต่อ 2 / 3 รายการ');
 assert.equal(await page.locator('.system-health-result').count(), await page.evaluate(()=>window.sgcuHealthCheck.getRows().length), 'Each result appears once');

 assert.ok(await page.locator('.system-health-result.is-ok').first().isVisible());
 assert.equal(await page.getByText('Missing or insufficient permissions.',{exact:false}).isVisible(),true);
 if(screenshots) await mkdir(root+'.local/health-ui',{recursive:true});
 for(const theme of ['light','dark']) {
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  if(theme==='dark') {
   const contrast=await page.locator('.system-health-badge, .system-health-result-detail, .system-health-category-count, .system-health-summary-label, .system-health-summary-card strong').evaluateAll(elements=>{
    const rgb=value=>(value.match(/[\d.]+/g)||[]).map(Number);
    const luminance=channels=>channels.slice(0,3).map(n=>{n/=255;return n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4}).reduce((sum,n,i)=>sum+n*[0.2126,0.7152,0.0722][i],0);
    return elements.map(el=>{
     let ancestor=el,bg;
     while(ancestor){const color=rgb(getComputedStyle(ancestor).backgroundColor);if(color.length===3||color[3]===1){bg=color;break}ancestor=ancestor.parentElement}
     const fg=luminance(rgb(getComputedStyle(el).color)), back=luminance(bg||[24,24,24]);
     return {text:el.textContent,ratio:(Math.max(fg,back)+0.05)/(Math.min(fg,back)+0.05)};
    });
   });
   assert.deepEqual(contrast.filter(item=>item.ratio<4.5),[], 'Dark-mode diagnostic text meets 4.5:1 contrast');
  }
  for(const width of [320,390,820,1280]) {
   await page.setViewportSize({width,height:1000});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow');
   assert.ok(await page.locator('.system-health-result-content').evaluateAll(cells=>cells.every(cell=>cell.scrollWidth<=cell.clientWidth+1)), 'No clipped diagnostic text');
   assert.ok(await page.locator('.system-health-result').evaluateAll(rows=>rows.every(row=>getComputedStyle(row).backgroundColor==='rgba(0, 0, 0, 0)')), 'No inherited zebra backgrounds');
   const total=await page.locator('.system-health-summary-card strong').evaluateAll(nodes=>nodes.reduce((sum,node)=>sum+Number(node.textContent),0));
   assert.equal(total,await page.evaluate(()=>window.sgcuHealthCheck.getRows().length));
   assert.equal(await page.locator('.system-health-table').count(),1);
   assert.equal(await page.locator('[data-health-category]').count(),0);
   assert.equal(await page.locator('.system-health-result:visible').count(),20);
   await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   if(screenshots) await page.screenshot({path:root+`.local/health-ui/${theme}-${width}.png`,fullPage:true});
  }
 }
 await page.evaluate(()=>{
  window.SGCU_APP_CONFIG={sheets:{projectSources:'/sheet.csv',borrowAssets:'/sheet.csv'}};
  window.sgcuFirestore.getDocs=()=>new Promise(resolve=>{window.releaseHealthRead ||= [];window.releaseHealthRead.push(resolve)});
  window.healthRun=window.sgcuHealthCheck.run();
 });
 assert.equal(await page.locator('#systemHealthRunBtn').isDisabled(),true);
 assert.equal(await page.locator('#systemHealthErrorCount').getAttribute('aria-label'),'กำลังตรวจ');
 assert.equal(await page.locator('.health-skeleton-number').count(),4);
 assert.equal(await page.locator('.system-health-loading .system-health-result').count(),20);
 assert.equal(await page.locator('.system-health-loading').getAttribute('aria-hidden'),'true');
 assert.equal(await page.locator('#systemHealthTableBody').getAttribute('aria-busy'),'true');
 assert.equal(await page.locator('#systemHealthCopyBtn').isDisabled(),true);
 for (const theme of ['light','dark']) {
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  for (const width of [390,1280]) {
   await page.setViewportSize({width,height:1000});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(screenshots) await page.screenshot({path:root+`.local/health-ui/loading-${theme}-${width}.png`,fullPage:true});
  }
 }
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await page.locator('.health-skeleton').first().evaluate(el=>getComputedStyle(el).animationName),'none');
 await page.evaluate(async()=>{window.releaseHealthRead.forEach(resolve=>resolve({size:0}));await window.healthRun;});
 assert.match(await page.locator('.system-health-overview').textContent(),/ไม่พบรายการที่ต้องตรวจแก้/);
 assert.equal(await page.locator('#systemHealthRunBtn').textContent(),'ตรวจอีกครั้ง');
 assert.equal(await page.locator('.health-skeleton').count(),0);
 assert.equal(await page.locator('#systemHealthTableBody').getAttribute('aria-busy'),'false');
 assert.equal(await page.locator('#systemHealthCopyBtn').isDisabled(),false);
 console.log('Health UI passed: table, categories, totals, dark contrast, skeleton lifecycle, reduced motion, light/dark at 320/390/820/1280.');
}finally{await browser.close()}
