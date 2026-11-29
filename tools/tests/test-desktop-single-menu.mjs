import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const source = await readFile('web/js/features/project/app.sorting-auth.js', 'utf8');
const sync = source.match(/function syncDesktopNavGroupVisibility\(\) \{[\s\S]*?\n\}/)[0];
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.setContent(`<nav class="desktop-nav" style="display:flex"><div class="nav-group is-open">
    <button class="nav-group-toggle" aria-expanded="true">หมวด</button>
    <div class="nav-group-menu show" aria-hidden="false">
      <a href="#first" data-page="first">งาน <span class="staff-menu-count">2</span></a>
      <a href="#second" data-page="second" style="display:none">เมนูที่สอง</a>
    </div></div></nav>`);
  await page.addStyleTag({ content: await readFile('web/css/core/navigation.css', 'utf8') });
  await page.addScriptTag({ content: sync });
  await page.evaluate(() => syncDesktopNavGroupVisibility());
  assert.equal(await page.locator('.nav-group-toggle').isVisible(), false);
  assert.equal(await page.locator('.nav-group-menu').getAttribute('aria-hidden'), 'false');
  assert.equal(await page.locator('.nav-group-menu').evaluate(el => getComputedStyle(el).position), 'static');
  assert.equal(await page.locator('.staff-menu-count').isVisible(), true);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.page), 'first');
  await page.keyboard.press('Enter');
  assert.ok(page.url().endsWith('#first'));
  await page.evaluate(() => {
    document.querySelector('[data-page="second"]').style.display = '';
    syncDesktopNavGroupVisibility();
  });
  assert.equal(await page.locator('.nav-group-toggle').isVisible(), true);
  assert.equal(await page.locator('.nav-group-menu').getAttribute('aria-hidden'), 'true');
  await page.locator('[data-page="first"]').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('[data-page="first"]').isVisible(), false);
  await page.evaluate(() => {
    document.querySelectorAll('a').forEach(link => link.style.display = 'none');
    syncDesktopNavGroupVisibility();
  });
  assert.equal(await page.locator('.nav-group').isVisible(), false);
  console.log('PASS desktop menus: direct single link, keyboard access, badge, multiple links and no access');
} finally {
  await browser.close();
}
