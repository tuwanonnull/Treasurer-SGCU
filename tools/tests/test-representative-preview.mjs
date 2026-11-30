// Run with npm run preview:representatives already serving the local preview.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
const browser = await chromium.launch();
try {
  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(process.env.REPRESENTATIVE_PREVIEW_URL || 'http://127.0.0.1:4187');
    for (const theme of ['light', 'dark']) {
      await page.locator('#previewTheme').selectOption(theme);
      await page.locator('#previewScenario').selectOption('populated');
      await page.locator('.representative-person').last().click();
      await page.locator('#previewScenario').selectOption('empty');
      assert.equal(await page.locator('.representative-person').count(), 0);
      assert.equal(await page.locator('.representative-roster').count(), 0);
      assert.equal(await page.locator('.representative-status-control').count(), 0);
      assert.equal(await page.locator('.list-empty-state').count(), 1);
      assert.match(await page.locator('.list-empty-state').innerText(), /ยังไม่มีคำขอตัวแทนองค์กร/);
      assert.equal(await page.locator('#staffApprovalDetailBody').getAttribute('data-application-id'), null);
      const layout = await page.locator('.representative-workspace').evaluate(el => ({
        overflow: el.scrollWidth > el.clientWidth,
        width: el.clientWidth,
        profileWidth: el.querySelector('.representative-profile').clientWidth,
        minHeight: el.getBoundingClientRect().height
      }));
      assert.equal(layout.overflow, false);
      assert.ok(Math.abs(layout.width - layout.profileWidth) <= 2);
      assert.ok(layout.minHeight >= 200);
      await page.locator('#previewScenario').selectOption('missing');
      assert.equal(await page.locator('#orgRepresentativeDetailStudentId').textContent(), '-');
      assert.equal(await page.locator('.list-empty-state').count(), 0);
      assert.doesNotMatch(await page.locator('.representative-profile').innerText(), /undefined|null/);
      await page.locator('#previewScenario').selectOption('populated');
      assert.equal(await page.locator('.representative-person').count(), 4);
      assert.equal(await page.locator('.representative-status-control').count(), 1);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('Representative empty state: full-width layout, no stale profile/actions, missing fields, light/dark and mobile/desktop passed.');
} finally { await browser.close(); }
