import {chromium,expect} from '@playwright/test';
import fs from 'node:fs/promises';
await fs.mkdir('.local/form-layouts',{recursive:true});
const browser=await chromium.launch();
try {
 for(const width of [1440,390]) {
  const page=await browser.newPage({viewport:{width,height:1000}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(process.env.FORM_PREVIEW_URL || 'http://127.0.0.1:4173/design-system-forms.html');
  await page.locator('#anatomy').check();
  await expect(page.locator('#form-anatomy-guide')).toBeVisible();
  for(const kind of ['borrow','budget','booking']) {
   await page.locator(`[name=example][value=${kind}]`).check();
   await page.locator('#save').click();
   await expect(page.locator('#sample-form [aria-invalid="true"]').first()).toBeFocused();
   await expect(page.locator('.sg-error:visible').first()).toBeVisible();
   await page.locator('#fill-demo').click();
   if(kind==='borrow'){
    await expect(page.locator('#field-assetName1')).toHaveValue('ปลั๊กพ่วง');
    await page.locator('#add-asset').click();
    await page.locator('#field-asset2').selectOption('A002');
    await page.locator('#field-qty2').fill('1');
    await expect(page.locator('#field-assetName2')).toHaveValue('โต๊ะพับ');
    await page.locator('#field-mode').selectOption('ยืมภายใต้โครงการ');
    await page.locator('#save').click();await expect(page.locator('#error-project')).toBeVisible();
    await page.locator('#field-project').selectOption({index:1});
    await page.locator('#field-return').fill('2026-12-02');await page.locator('#save').click();
    await expect(page.locator('#error-return')).toBeVisible();await page.locator('#field-return').fill('2026-12-04');
   }
   if(kind==='budget'){
    await page.locator('#field-operators').fill('1.5');await page.locator('#save').click();
    await expect(page.locator('#error-operators')).toBeVisible();await page.locator('#field-operators').fill('25');
    await page.locator('#field-expense').fill('0');
   }
   if(kind==='booking'){
    await page.locator('#field-end').fill('08:00');await page.locator('#save').click();
    await expect(page.locator('#error-end')).toBeVisible();await page.locator('#field-end').fill('11:00');
   }
   await page.locator('#save').click();await expect(page.locator('.sg-error:visible')).toHaveCount(0);
   await expect(page.locator('#form-feedback')).toContainText('บันทึกตัวอย่างแล้ว');
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await page.locator('[name=example][value=borrow]').check();
  await expect(page.locator('#field-qty2')).toHaveValue('1');
  await page.locator('#remove-asset').click();await expect(page.locator('#field-qty2')).toHaveCount(0);
  await page.locator('#cancel').click();await expect(page.locator('#field-purpose')).toHaveValue('');
  await page.locator('#fill-demo').click();
  for(const theme of ['light','dark']){
   await page.locator('#theme').selectOption(theme);await page.evaluate(()=>document.fonts.ready);
   const purpose=await page.locator('#field-purpose').inputValue();
   for(const grouping of ['inset','tinted','single']){
    await page.locator('#grouping').selectOption(grouping);
    await expect(page.locator('body')).toHaveAttribute('data-grouping',grouping);
    await expect(page.locator('#field-purpose')).toHaveValue(purpose);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:`.local/form-layouts/${width}-${theme}-${grouping}.png`,fullPage:true,animations:'disabled'});
   }
  }
  expect(errors).toEqual([]);await page.close();console.log(`Form layouts and validation passed at ${width}px`);
 }
}finally{await browser.close();}
