import {chromium,expect} from '@playwright/test';
import fs from 'node:fs/promises';
await fs.mkdir('.local/feedback-patterns',{recursive:true});
const browser=await chromium.launch();
try {
 for(const width of [1440,390]) {
  const page=await browser.newPage({viewport:{width,height:1000}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(process.env.FEEDBACK_PREVIEW_URL||'http://127.0.0.1:4175/design-system-feedback.html');
  await page.locator('#record-name').fill('ข้อมูลตัวอย่างที่มีชื่อยาวสำหรับทดสอบการแจ้งผลบนมือถือ');
  await page.locator('#save-outcome').selectOption('error');
  await page.locator('#save').click();
  await expect(page.locator('#save')).toBeDisabled();
  await expect(page.locator('#save')).toHaveAttribute('aria-busy','true');
  await expect(page.locator('#save-error')).toBeVisible();
  await expect(page.locator('#record-name')).toHaveValue('ข้อมูลตัวอย่างที่มีชื่อยาวสำหรับทดสอบการแจ้งผลบนมือถือ');
  await page.locator('#save-outcome').selectOption('success');
  await page.locator('#save').click();
  await expect(page.locator('#save-status')).toHaveText('บันทึกตัวอย่างแล้ว');
  await expect(page.locator('#save-error')).toBeHidden();
  await expect(page.locator('#save')).toBeEnabled();
  await page.locator('#retry').click();
  await expect(page.locator('#retry')).toBeDisabled();
  await expect(page.locator('#load-status')).toContainText('3 รายการ');
  await expect(page.locator('#load-error')).toBeHidden();
  await expect(page.locator('#reset-load')).toBeFocused();
  await page.locator('#reset-load').click();
  await expect(page.locator('#load-error')).toBeVisible();
  await page.locator('#open-confirm').click();
  await expect(page.locator('#cancel-confirm')).toBeFocused();
  await page.keyboard.press('Tab');await expect(page.locator('#confirm-delete')).toBeFocused();
  await page.keyboard.press('Tab');await expect(page.locator('#close-confirm')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#open-confirm')).toBeFocused();
  await expect(page.locator('#sample-record')).toBeVisible();
  await expect(page.locator('body')).not.toHaveClass(/has-layout-dialog/);
  await page.locator('#open-confirm').click();await page.locator('#confirm-delete').click();
  await expect(page.locator('#sample-record')).toBeHidden();
  await expect(page.locator('#reset-record')).toBeFocused();
  await page.locator('#reset-record').click();
  await expect(page.locator('#sample-record')).toBeVisible();
  for(const theme of ['light','dark']) {
   await page.locator('#theme').selectOption(theme);
   await page.locator('#anatomy').check();
   await page.screenshot({path:`.local/feedback-patterns/${width}-${theme}.png`,fullPage:true,animations:'disabled'});
   await page.locator('#open-confirm').click();
   await page.screenshot({path:`.local/feedback-patterns/${width}-${theme}-dialog.png`,animations:'disabled'});
   await page.locator('#cancel-confirm').click();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('#save').click();
  expect(await page.locator('.feedback-spinner').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  await expect(page.locator('#save-status')).toHaveText('บันทึกตัวอย่างแล้ว');
  expect(errors).toEqual([]);await page.close();console.log(`Feedback states and keyboard controls passed at ${width}px`);
 }
} finally {await browser.close();}
