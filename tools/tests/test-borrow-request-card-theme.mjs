import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from '@playwright/test';

const root = new URL('../../web/', import.meta.url);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://sgcu.local' || !/\.(css|html)$/.test(url.pathname)) return route.abort();
    try {
      await route.fulfill({ body: await fs.readFile(new URL(url.pathname.slice(1), root)),
        contentType: url.pathname.endsWith('.css') ? 'text/css' : 'text/html' });
    } catch { await route.abort(); }
  });
  await page.goto('http://sgcu.local/index.html');
  await page.evaluate(html => {
    document.body.innerHTML = html;
    document.querySelector('.page-view').classList.add('active');
    document.querySelectorAll('.section-appear').forEach(el => el.classList.add('section-visible'));
    document.querySelector('#staffBorrowQueueTableBody').innerHTML = `<tr class="borrow-staff-row" tabindex="0"><td colspan="5">
      <article class="borrow-staff-request-card">
        <header class="borrow-queue-card-header"><span class="borrow-staff-request-no">คำขอทดสอบ</span></header>
        <div class="borrow-staff-card-main"><div class="borrow-staff-card-name">ผู้ขอทดสอบ</div></div>
        <div class="borrow-staff-card-assets">รายการพัสดุ</div>
        <div class="borrow-staff-card-period"><select aria-label="สถานะ"><option>คืนแล้ว</option></select></div>
      </article></td></tr>`;
  }, await fs.readFile(new URL('partials/borrow-assets-staff.html', root), 'utf8'));
  await page.addStyleTag({content:'* { animation:none !important; transition:none !important; }'});
  const row = page.locator('#staffBorrowQueue .borrow-staff-row');
  const card = row.locator('.borrow-staff-request-card');
  const background = () => card.evaluate(el => getComputedStyle(el).backgroundColor);
  for (const width of [1440, 390]) {
    await page.setViewportSize({width, height:900});
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; document.activeElement?.blur(); });
    await page.mouse.move(0, 0);
    assert.equal(await background(), 'rgb(34, 34, 34)', 'Normal card uses dark surface');
    await card.hover();
    assert.equal(await background(), 'rgb(44, 44, 44)', 'Hover uses raised dark surface');
    await row.focus();
    await page.mouse.move(0, 0);
    assert.equal(await background(), 'rgb(44, 44, 44)', 'Focus must stay dark after pointer leaves');
    await row.locator('select').focus();
    assert.equal(await background(), 'rgb(44, 44, 44)', 'Focus within the status control must stay dark');
    const text = await row.locator('.borrow-staff-card-name').evaluate(el => getComputedStyle(el).color);
    assert.equal(text, 'rgb(242, 242, 242)');
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; document.activeElement?.blur(); });
    assert.notEqual(await background(), 'rgb(44, 44, 44)', 'Light theme remains separate');
  }
  console.log('Borrow cards: normal, hover, focus after pointer exit, focused control, and light mode passed at desktop/mobile widths.');
} finally { await browser.close(); }
