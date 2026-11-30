import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
const browser = await chromium.launch({ headless: true });
const url = process.env.TABLE_PREVIEW_URL || 'http://127.0.0.1:4173/design-system-table.html';
await fs.mkdir('.local/design-system-table', { recursive: true });
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(url).origin ? route.continue() : route.abort());
    await page.goto(url);
    await page.locator('#group').selectOption('ชมรม');
    await page.locator('#search').fill('ศิลปะ');
    await page.locator('#reset').click();
    await expect(page.locator('#search')).toHaveValue('');
    await expect(page.locator('#search')).toBeFocused();
    await expect(page.locator('#group')).toHaveValue('');
    await expect(page.locator('#year')).toHaveValue('');
    await page.locator('#group').selectOption('ชมรม');
    await page.locator('[data-clear-filter="group"]').click();
    await expect(page.locator('#group')).toHaveValue('');
    await expect(page.locator('#group')).toBeFocused();
    await expect(page.locator('#reset')).toBeDisabled();
    await expect(page.locator('#filter-chips')).toBeHidden();
    await expect(page.locator('#metric-count')).toHaveText('16 โครงการ');
    await page.locator('#year').selectOption('2569');
    await expect(page.locator('.project-workspace .filters')).toHaveCount(0);
    for (const [choice, family] of [['kanit', 'Kanit'], ['noto', 'Noto Sans Thai'], ['system', 'system-ui']]) {
      await page.locator('#font').selectOption(choice);
      if (choice !== 'system') {
        const loaded = await page.evaluate(async family => (await document.fonts.load(`400 16px "${family}"`, 'สถานะโครงการ')).length, family);
        expect(loaded).toBeGreaterThan(0);
      }
      expect(await page.locator('body').evaluate(el => getComputedStyle(el).fontFamily)).toContain(family);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.locator('#font').selectOption('kanit');
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#component-view').selectOption('filters');
    await page.locator('#filter-anatomy').check();
    await expect(page.locator('body')).toHaveAttribute('data-filter-anatomy', 'true');
    await page.screenshot({path:`.local/design-system-table/${width}-filters.png`,fullPage:true,animations:'disabled'});
    await page.locator('#filter-anatomy').uncheck();
    await expect(page.locator('.external-filters')).toBeVisible();
    await expect(page.locator('.metrics')).toBeHidden();
    await expect(page.locator('.project-workspace')).toBeHidden();
    await page.locator('#search').fill('SGCU-069-005');
    await expect(page.locator('#component-result')).toContainText('จาก 1 โครงการ');
    await page.locator('#component-view').selectOption('summary');
    await expect(page.locator('#metric-count')).toHaveText('1 โครงการ');
    await expect(page.locator('.metrics')).toBeVisible();
    await page.locator('#component-view').selectOption('controls');
    await expect(page.locator('#export')).toBeVisible();
    await expect(page.locator('#data-view')).toBeHidden();
    await page.locator('#component-view').selectOption('table');
    await expect(page.locator('#data-view')).toBeVisible();
    await expect(page.locator('#export')).toBeHidden();
    await page.locator('#component-view').selectOption('detail');
    await page.locator('#open-detail-sample').click();
    await expect(page.locator('#details')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#open-detail-sample')).toBeFocused();
    await page.locator('#component-view').selectOption('all');
    await expect(page.locator('#search')).toHaveValue('SGCU-069-005');
    await page.locator('#search').fill('');
    const items = page.locator(width > 640 ? '#rows > tr' : '.project-mobile-card');
    await expect(items).toHaveCount(5);
    await expect(page.locator('#metric-count')).toHaveText('12 โครงการ');
    await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
    await expect(page.locator('#page-info')).toHaveText('หน้า 2 / 3');
    await page.locator('#search').fill('SGCU-069-005');
    await expect(items).toHaveCount(1);
    await expect(page.locator('#metric-total')).toHaveText('45,600.50');
    await page.getByRole('button', { name: 'ดูรายละเอียด นิทรรศการศิลปะและวัฒนธรรมร่วมสมัยของนิสิต', exact: true }).click();
    await expect(page.locator('#details')).toBeVisible();
    await expect(page.locator('#detail-fields')).toContainText('45,600.50 บาท');
    await page.keyboard.press('Escape');
    await expect(page.locator('#details')).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'ดูรายละเอียด นิทรรศการศิลปะและวัฒนธรรมร่วมสมัยของนิสิต', exact: true })).toBeFocused();
    await page.getByRole('button', { name: 'ล้างตัวกรอง', exact: true }).click();
    await page.locator('#group').selectOption('ชมรม');
    await page.locator('#year').selectOption('2568');
    await page.locator('#organization').selectOption('ชมรมกีฬา');
    await expect(items).toHaveCount(1);
    await expect(page.locator('#metric-approved')).toHaveText('1 โครงการ');
    await page.getByRole('button', { name: 'ล้างตัวกรอง', exact: true }).click();
    if (width > 640) {
      await page.getByRole('button', { name: 'งบประมาณ (บาท)' }).click();
      await expect(items.first()).toContainText('กิจกรรมแลกเปลี่ยนเครื่องดนตรี');
      await expect(page.locator('th[data-key="budget"]')).toHaveAttribute('aria-sort', 'ascending');
      await page.getByRole('button', { name: 'งบประมาณ (บาท)' }).click();
      await expect(items.first()).toContainText('งานต้อนรับนิสิตใหม่');
      await expect(page.locator('th[data-key="budget"]')).toHaveAttribute('aria-sort', 'descending');
    }
    await page.locator('#search').fill('no-such-project');
    await expect(page.locator('#state-title')).toHaveText('ไม่พบโครงการที่ตรงกัน');
    await expect(page.locator('#next')).toBeDisabled();
    await page.locator('#state-action').click();
    for (const [value, title] of [['loading', 'กำลังโหลดโครงการ'], ['empty', 'ยังไม่มีโครงการ'], ['error', 'โหลดข้อมูลไม่สำเร็จ']]) {
      await page.locator('#scenario').selectOption(value);
      await expect(page.locator('#state-title')).toHaveText(title);
      await expect(page.locator('#approval-percent')).toHaveText('—');
      await expect(page.locator('#data-view')).toBeHidden();
      await page.locator('#state-action').click();
      await expect(items).toHaveCount(5);
    }
    await page.locator('#year').selectOption('2569');
    await expect(page.locator('#metric-count')).toHaveText('12 โครงการ');
    await expect(page.locator('#metric-pending')).toHaveText('8 โครงการ');
    await expect(page.locator('#metric-approved')).toHaveText('4 โครงการ');
    await expect(page.locator('#metric-closed')).toHaveText('3 โครงการ');
    await expect(page.locator('#approval-percent')).toHaveText('33.3%');
    await expect(page.locator('#closure-percent')).toHaveText('25%');
    await page.locator('#search').fill('SGCU-069-001');
    await expect(items).toContainText('โครงการรับเงินแล้ว');
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#export').click();
    const download = await downloadPromise;
    const csv = await fs.readFile(await download.path(), 'utf8');
    expect(csv).toContain('โครงการรับเงินแล้ว');
    expect(csv.trim().split('\r\n')).toHaveLength(2);
    await page.getByRole('button', { name: 'ล้างตัวกรอง', exact: true }).click();
    await page.locator('#page-size').selectOption('20');
    await expect(items).toHaveCount(16);
    await expect(page.locator('#next')).toBeDisabled();
    if (width > 640) {
      await page.locator('.project-table-scroll').evaluate(el => { el.scrollTop = 200; });
      const top = await page.locator('.project-table-scroll').boundingBox();
      const head = await page.locator('thead th').first().boundingBox();
      expect(Math.abs(top.y - head.y)).toBeLessThan(2);
    }
    await page.locator('#page-size').selectOption('5');
    for (const theme of ['light', 'dark']) {
      await page.locator('#theme').selectOption(theme);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: `.local/design-system-table/${width}-${theme}.png`, fullPage: true });
      await page.locator('#component-view').selectOption('summary');
      await page.locator('.sg-summary').screenshot({path:`.local/design-system-table/${width}-${theme}-summary.png`});
      await page.locator('#component-view').selectOption('all');
    }
    await page.emulateMedia({ colorScheme: 'light' });
    await page.locator('#theme').selectOption('system');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(errors).toEqual([]);
    await page.close();
    console.log(`Table interactions, states, responsive layout and themes passed at ${width}px`);
  }
} finally { await browser.close(); }
