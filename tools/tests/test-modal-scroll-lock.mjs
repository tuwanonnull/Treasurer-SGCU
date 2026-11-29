import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { PNG } from '../../node_modules/playwright-core/lib/utilsBundle.js';
import { readCssSource } from '../lib/source-includes.mjs';

const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
try {
  const page = await browser.newPage();
  const css = await readCssSource(new URL('../../web/css/style.css', import.meta.url));
  const themeCss = await fs.readFile(new URL('../../web/css/components/theme-preview.css', import.meta.url), 'utf8');
  const dialogJs = await fs.readFile(new URL('../../web/js/core/app.dialog.js', import.meta.url), 'utf8');
  for (const theme of ['light', 'dark']) {
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await page.setContent(`<html data-theme="${theme}"><body><main style="height:2000px;width:70%;margin:auto">Page</main><div class="modal"><div class="modal-dialog"><button>Close</button></div></div></body></html>`);
      await page.addStyleTag({ content: css + '\n' + themeCss });
      await page.addScriptTag({ content: dialogJs });
      await page.evaluate(() => window.scrollTo(0, 200));
      const before = await page.locator('main').boundingBox();
      await page.evaluate(() => openDialog(document.querySelector('.modal')));
      await page.waitForTimeout(450);
      assert.deepEqual(await page.locator('main').boundingBox(), before, 'Opening must preserve page geometry');
      assert.equal(await page.evaluate(() => window.scrollY), 200);
      const png = PNG.sync.read(await page.screenshot());
      const pixel = x => [...png.data.subarray((100 * png.width + x) * 4, (100 * png.width + x) * 4 + 3)];
      const edge = pixel(width - 1);
      const backdrop = pixel(width - 25);
      assert.ok(edge.every((value, i) => Math.abs(value - backdrop[i]) < 4), `${theme}/${width}: gutter ${edge} must match backdrop ${backdrop}`);
      // Reopening during the fade must cancel the pending unlock.
      await page.evaluate(() => {
        closeDialog(document.querySelector('.modal'));
        openDialog(document.querySelector('.modal'));
      });
      await page.waitForTimeout(450);
      assert.equal(await page.evaluate(() => document.body.classList.contains('has-modal')), true);
      await page.evaluate(() => closeDialog(document.querySelector('.modal')));
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains('has-modal-scroll-lock')), true);
      await page.waitForTimeout(450);
      assert.deepEqual(await page.locator('main').boundingBox(), before, 'Closing must preserve page geometry');
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains('has-modal-scroll-lock')), false);
      console.log(`Modal edge and scroll lock passed: ${theme}, ${width}px`);
    }
  }
} finally {
  await browser.close();
}
