import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from '@playwright/test';

// Test the running full site, without replacing authentication or application data.
const url = 'http://127.0.0.1:4181/#login';
const browser = await chromium.launch({ headless: true });
try {
  await fs.mkdir('.local/tour-4181', { recursive: true });
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200);
    await page.locator('#loginPageGoogleBtn').waitFor({ state: 'visible' });
    assert.equal(page.url(), url);
    assert.equal(await page.locator('.page-view.active').getAttribute('data-page'), 'login');
    for (const name of ['app.tour-policy.js', 'app.onboarding-tour.js']) {
      const src = await page.locator(`script[src*="/${name}"]`).getAttribute('src');
      const asset = await context.request.get(new URL(src, url).href);
      assert.equal(asset.status(), 200);
      assert.equal(await asset.text(), await fs.readFile(`web/js/core/${name}`, 'utf8'), `${name} must match current source`);
    }
    assert.equal(await page.locator('.sgcu-tour[open]').count(), 0, 'Signed-out visitors should not receive a tour');
    await page.screenshot({ path: `.local/tour-4181/login-${width}.png`, fullPage: true });
    await context.close();
  }
  console.log(`PASS: ${url} — mobile/desktop login and current tour assets.`);
  console.log('Authenticated tour interactions require a signed-in session and are not covered by this check.');
} finally {
  await browser.close();
}
