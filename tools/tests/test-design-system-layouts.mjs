import {chromium, expect} from '@playwright/test';
import fs from 'node:fs/promises';
await fs.mkdir('.local/layout-patterns', {recursive:true});
const browser=await chromium.launch();
const url=process.env.LAYOUT_PREVIEW_URL || 'http://127.0.0.1:4173/design-system-layouts.html';
try {
 for(const width of [1440,390]) {
  const page=await browser.newPage({viewport:{width,height:1000}});
  const records = width <= 640 ? '#table-mobile-cards .pattern-item' : '#table-body tr';
  const recordButtons = width <= 640 ? '#table-mobile-cards button' : '#table-body button';
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(url + '#layout=table');
  await expect(page.locator('[data-layout=cards]')).toBeHidden();
  await expect(page.locator('[data-layout=table]')).toBeVisible();
  await page.locator('#layout').selectOption('all');
  await expect(page.locator('[data-layout=cards]')).toBeVisible();
  for(const dataset of ['projects','bookings','people']) {
   await page.locator(`[name=dataset][value=${dataset}]`).check();
   await expect(page.locator(`[name=table-dataset][value=${dataset}]`)).toBeChecked();
   await page.locator('#table-page-size').selectOption('2');
   await expect(page.locator(records)).toHaveCount(2);
   await expect(page.locator('#table-previous')).toBeDisabled();
   await page.locator('#table-next').click();
   await expect(page.locator(records)).toHaveCount(1);
   await expect(page.locator('#table-page-info')).toHaveText('หน้า 2 / 2');
   await expect(page.locator('#table-next')).toBeDisabled();
   const downloadPromise = page.waitForEvent('download');
   await page.locator('#table-export').click();
   const download = await downloadPromise;
   const csv = await fs.readFile(await download.path(), 'utf8');
   expect(csv.startsWith('\uFEFF')).toBe(true);
   expect(csv.trim().split('\r\n')).toHaveLength(4);
   await page.locator('#table-page-size').selectOption('5');
   await expect(page.locator('#table-page-info')).toHaveText('หน้า 1 / 1');
   await expect(page.locator('#cards article')).toHaveCount(3);
   await expect(page.locator(records)).toHaveCount(3);
   const aligns=await page.locator('#table-body tr').first().locator('td').evaluateAll(cells=>cells.map((cell,i)=>({actual:getComputedStyle(cell).textAlign,expected:i===0?'left':cell.classList.contains('pattern-number')?'right':'center'})));
   expect(aligns.every(cell=>cell.actual===cell.expected)).toBe(true);
   if(width>760) {
    const tops=await page.locator('#cards .pattern-facts:not([data-count="1"])').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().top));
    expect(Math.max(...tops)-Math.min(...tops)).toBeLessThan(1);
   }
   await page.locator('#cards button').first().click();
   await expect(page.locator('#detail')).toBeVisible();
   await page.keyboard.press('Escape');
   await expect(page.locator('#cards button').first()).toBeFocused();
   await page.locator(width <= 640 ? '#table-mobile-cards .pattern-item' : '#table-body tr td').first().click();
   await expect(page.locator('#detail')).toBeVisible();
   await page.keyboard.press('Escape');
   await expect(page.locator('#detail')).not.toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  expect(await page.locator('thead th').evaluateAll(nodes => nodes.every(node => getComputedStyle(node).textAlign === 'center'))).toBe(true);
  expect(await page.locator('#cards .pattern-facts dd').evaluateAll(nodes => nodes.every(node => getComputedStyle(node).textAlign === 'left'))).toBe(true);
  await page.locator('#cards button').first().click();
  await page.locator('#detail-title').click();
  await expect(page.locator('#detail')).toBeVisible();
  await page.mouse.click(4,4);
  await expect(page.locator('#detail')).not.toBeVisible();
  await expect(page.locator('#cards button').first()).toBeFocused();
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('#cards button').first().click();
  expect(await page.locator('#detail').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  await page.locator('#close').click();
  await expect(page.locator('#detail')).not.toBeVisible();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await expect(page.locator('#cards article').last().locator('.pattern-status')).toHaveCount(0);
  await expect(page.locator('#cards article').last().locator('.pattern-facts > div')).toHaveCount(1);
  await expect(page.locator('#table-body tr').last()).toContainText('—');
  await expect(page.locator('#cards .pattern-code')).toHaveCount(3);
  expect(await page.locator('#cards .pattern-facts[data-count="1"]').evaluate(el => getComputedStyle(el).borderTopWidth)).toBe('0px');
  for (const value of ['rows-right','rows-left','columns']) {
    await page.locator('#card-details').selectOption(value);
    expect(await page.locator('#cards .pattern-facts dd').evaluateAll(nodes => nodes.every(el => getComputedStyle(el).textAlign === (document.getElementById('card-details').value === 'rows-right' ? 'right' : 'left')))).toBe(true);
  }
  await page.locator('#layout').selectOption('table');
  await expect(page).toHaveURL(/#layout=table$/);
  await expect(page.locator('[data-layout=cards]')).toBeHidden();
  await expect(page.locator('[data-layout=table]')).toBeVisible();
  await page.locator('#anatomy').check();
  await expect(page.locator('#anatomy-guide')).toBeVisible();
  await page.screenshot({path:`.local/layout-patterns/${width}-table-anatomy.png`,fullPage:true,animations:'disabled'});
  await page.locator('#layout').selectOption('all');
  await page.locator('#anatomy').uncheck();
  for(const theme of ['light','dark']) {
   await page.locator('#theme').selectOption(theme);
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:`.local/layout-patterns/${width}-${theme}.png`,fullPage:true,animations:'disabled'});
  }
  await page.locator('#layout').selectOption('table');
  await page.locator('#table-page-size').selectOption('10');
  for (const dataset of ['projects', 'bookings', 'people']) {
   await page.locator('#table-page-size').selectOption('10');
   await page.locator(`[name=table-dataset][value=${dataset}]`).check();
   await page.locator('#scenario').selectOption('many');
   await expect(page.locator('#table-total')).toHaveText('ทั้งหมด 48 รายการ');
   await expect(page.locator(records)).toHaveCount(10);
   for (let i=0;i<4;i++) await page.locator('#table-next').click();
   await expect(page.locator(records)).toHaveCount(8);
   await expect(page.locator('#table-page-info')).toHaveText('หน้า 5 / 5');
   await expect(page.locator('#table-next')).toBeDisabled();
   await page.locator(recordButtons).last().click();
   await expect(page.locator('#detail-title')).toContainText('· 48');
   await page.keyboard.press('Escape');
   await expect(page.locator('#detail')).toBeHidden();
   const downloadPromise=page.waitForEvent('download');
   await page.locator('#table-export').click();
   const download=await downloadPromise;
   expect((await fs.readFile(await download.path(),'utf8')).trim().split('\r\n')).toHaveLength(49);
   await page.locator('#table-page-size').selectOption('all');
   await expect(page.locator(records)).toHaveCount(48);
   await expect(page.locator('#table-pagination')).toBeHidden();
   const scrollArea=page.locator('.pattern-table-scroll');
   expect(await scrollArea.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
   await scrollArea.evaluate(el=>{el.scrollTop=400;});
   const top=(await scrollArea.boundingBox()).y;
   if(width > 640) expect(Math.abs((await page.locator('#table-head th').first().boundingBox()).y-top)).toBeLessThan(3);
   else expect(await scrollArea.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
   await page.locator('#table-page-size').selectOption('10');
   await expect(page.locator('#table-pagination')).toBeVisible();
   await expect(page.locator('#table-page-info')).toHaveText('หน้า 1 / 5');
   await page.locator('#table-page-size').selectOption('all');
   for(const theme of ['light','dark']) {
    await page.locator('#theme').selectOption(theme);
    await page.locator('#scenario').selectOption('loading');
    await expect(page.locator('#table-body')).toHaveAttribute('aria-busy','true');
    await expect(page.locator('#table-body button')).toHaveCount(0);
    await expect(page.locator('#table-total')).toHaveText('กำลังโหลด…');
    await expect(page.locator('#table-export')).toBeDisabled();
    await expect(page.locator('#table-next')).toBeDisabled();
    await expect(page.locator('#table-previous')).toBeDisabled();
    await page.emulateMedia({reducedMotion:'reduce'});
    expect(await page.locator(width <= 640 ? '#table-mobile-cards .pattern-skeleton' : '#table-body .pattern-skeleton').first().evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
    await page.locator('[data-layout=table]').screenshot({path:`.local/layout-patterns/${width}-${dataset}-${theme}-loading.png`,animations:'disabled'});
    await page.locator('#scenario').selectOption('empty');
    await expect(page.locator('#table-empty')).toBeVisible();
    await expect(page.locator('#table-total')).toHaveText('ทั้งหมด 0 รายการ');
    await expect(page.locator('#table-export')).toBeDisabled();
    await expect(page.locator('#table-page-info')).toHaveText('หน้า 0 / 0');
    await page.locator('[data-layout=table]').screenshot({path:`.local/layout-patterns/${width}-${dataset}-${theme}-empty.png`,animations:'disabled'});
    await page.locator('#show-sample').click();
    await expect(page.locator(records)).toHaveCount(3);
    await expect(page.locator('#table-body')).toHaveAttribute('aria-busy','false');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   }
  }
  expect(errors).toEqual([]); await page.close();
  console.log(`Layout patterns passed at ${width}px across all three datasets.`);
 }
} finally {await browser.close();}
