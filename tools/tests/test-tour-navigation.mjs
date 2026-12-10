import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { server } from '../preview/serve-onboarding-preview.mjs';
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true });
try {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/?autologin=1`);
    await page.getByRole('button', { name: 'เริ่มแนะนำ', exact: true }).click();
    for (const [title, destination] of [['หาแบบฟอร์มได้ที่นี่','financial-docs'], ['ติดตามโครงการ','project-status'], ['ต้องการยืมพัสดุ เริ่มที่นี่','borrow-assets'], ['วางแผนใช้ห้องประชุม','meeting-room-booking']]) {
      await page.getByRole('heading', { name: title, exact: true }).waitFor();
      const anchor = page.locator('.sgcu-tour-anchor');
      assert.equal(await anchor.getAttribute('data-page'), destination);
      if (width === 390 && ['project-status','meeting-room-booking'].includes(destination)) {
        assert.equal(await anchor.evaluate(el => !!el.closest('[data-mobile-bottom-nav="general"]')), true);
      }
      await page.getByRole('button', { name: destination === 'meeting-room-booking' ? 'เสร็จสิ้น' : 'ถัดไป', exact: true }).click();
    }
    await page.getByRole('heading', { name: 'พร้อมเริ่มใช้งานแล้ว' }).waitFor();
    await page.getByRole('button', { name: 'เสร็จสิ้น', exact: true }).click();
    // Replay includes the account link duplicated across the two mobile roles.
    await page.evaluate(() => { document.querySelector('#onboardingReplayBtn').click(); });
    await page.getByRole('button', { name: 'เริ่มแนะนำ', exact: true }).click();
    for (let i = 0; i < 4; i++) {
      await page.waitForFunction(() => document.querySelector('.sgcu-tour-card')?.getAttribute('aria-busy') !== 'true');
      await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
    }
    await page.getByRole('heading', { name: 'หน้าบัญชี', exact: true }).waitFor();
    assert.equal(await page.locator('.sgcu-tour-anchor').isVisible(), true);
    if (width === 390) assert.equal(await page.locator('.sgcu-tour-anchor').evaluate(el => el.closest('[data-mobile-nav]').dataset.mobileNav), 'general');
    const policy = await page.evaluate(() => {
      const tour = sgcuTourPolicy.build({ mode: 'staff', staffApproved: true, pages: ['login','staff-manage','system-admin-staff','content-news-staff'] });
      return sgcuTourPolicy.pending(tour);
    });
    assert.ok(policy.some(step => step.page === 'staff-manage' && step.pageIds.includes('system-admin-staff') && !step.nav));
    assert.ok(policy.some(step => step.page === 'staff-manage' && step.pageIds.includes('content-news-staff') && !step.nav));
    await page.goto(`http://127.0.0.1:${server.address().port}/?persona=head&mode=staff&approval=approved&autologin=1`);
    await page.getByRole('button', { name: 'เริ่มแนะนำ', exact: true }).click();
    for (const title of ['ขณะนี้คุณอยู่ในโหมดสตาฟ', 'เข้าถึงงานโครงการและข้อมูล', 'ตรวจสอบคำขอที่รับผิดชอบ']) {
      await page.getByRole('heading', { name: title, exact: true }).waitFor();
      await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
    }
    for (const [group, title] of [['users','จัดการผู้ใช้งานและสิทธิ์'], ['content','ดูแลข้อมูลบนเว็บไซต์'], ['system','ตรวจระบบและการเข้าใช้งาน']]) {
      await page.getByRole('heading', { name: title, exact: true }).waitFor();
      assert.equal(await page.locator('.page-view.active').getAttribute('data-page'), 'staff-manage');
      assert.equal(await page.locator('.sgcu-tour-anchor').evaluate(el => el.closest('[data-tour-group]').dataset.tourGroup), group);
      await page.locator('#mobileMenu').waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
    }
    await page.getByRole('heading', { name: 'เปิดคู่มือจากบัญชีของฉัน', exact: true }).waitFor();
    await page.getByRole('button', { name: 'ย้อนกลับ', exact: true }).click();
    await page.getByRole('heading', { name: 'ตรวจระบบและการเข้าใช้งาน', exact: true }).waitFor();
    assert.equal(await page.locator('.page-view.active').getAttribute('data-page'), 'staff-manage');
    await context.close();
  }
  console.log('Tour navigation: desktop, mobile shortcuts, account role and management paths passed.');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
