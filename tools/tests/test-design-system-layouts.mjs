import {chromium, expect} from '@playwright/test';
import fs from 'node:fs/promises';
await fs.mkdir('.local/layout-patterns', {recursive:true});
const browser=await chromium.launch();
try {
 for(const width of [1440,390]) {
  const page=await browser.newPage({viewport:{width,height:1000}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:4173/design-system-layouts.html');
  for(const dataset of ['projects','bookings','people']) {
   await page.locator(`[name=dataset][value=${dataset}]`).check();
   await expect(page.locator('#cards article')).toHaveCount(3);
   await expect(page.locator('#table-body tr')).toHaveCount(3);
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
   await page.locator('#table-body tr td').nth(2).click();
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
  await expect(page.locator('[data-layout=cards]')).toBeHidden();
  await expect(page.locator('[data-layout=table]')).toBeVisible();
  await page.locator('#anatomy').check();
  await expect(page.locator('#anatomy-guide')).toBeVisible();
  await page.locator('#layout').selectOption('all');
  await page.locator('#anatomy').uncheck();
  for(const theme of ['light','dark']) {
   await page.locator('#theme').selectOption(theme);
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:`.local/layout-patterns/${width}-${theme}.png`,fullPage:true});
  }
  expect(errors).toEqual([]); await page.close();
  console.log(`Layout patterns passed at ${width}px across all three datasets.`);
 }
} finally {await browser.close();}
