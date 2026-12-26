import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { readCssSource } from '../lib/source-includes.mjs';

const html = await readFile('dist/index.html', 'utf8');
const auth = await readFile('web/js/features/project/app.sorting-auth.js', 'utf8');
const functions = ['getAllowedPagesForCurrentState', 'updateNavVisibility', 'updateNavForStaff', 'syncDesktopNavGroupVisibility', 'syncMobileNavGroupVisibility', 'syncMobileBottomNavVisibility']
  .map(name => auth.match(new RegExp(`function ${name}\\([^]*?\\n\\}`))[0]).join('\n');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  // Use the built shell without Firebase or feature scripts; exercise real permission/menu functions.
  await page.setContent(html.replace(/<script\b[^]*?<\/script>/g, '').replace(/<link\b[^>]*>/g, ''));
  await page.addStyleTag({ content: await readFile('web/css/core/navigation.css', 'utf8') });
  await page.addScriptTag({ content: `
    let staffViewMode = 'staff', isUserAuthenticated = true, staffAuthUser = {};
    let currentUserProfileType = 'student', currentRepresentativeApprovalState = {hasApproved:false};
    let granted = ['login','content-news-staff'];
    let isHeadStaffProfile = () => false;
    const getAllowedStaffPagesByProfile = () => new Set(granted);
    const navLinksAll = Array.from(document.querySelectorAll('header nav a[data-visible], .staff-manage-page a[data-visible]'));
    ${functions}
    updateNavVisibility(true); updateNavForStaff(staffAuthUser);
  ` });
  assert.equal(await page.locator('#desktopNavStaff > a[data-page="account-work"]').count(), 0);
  assert.equal(await page.locator('#desktopNavStaff .nav-group:has(a[data-page="account-work"]) .nav-group-toggle').textContent(), 'บัญชีของฉัน');
  assert.equal(await page.locator('#desktopNavGeneral .nav-group:has(a[data-page="account-work"]) .nav-group-toggle').textContent(), 'บัญชีของฉัน');
  assert.equal(await page.locator('.staff-manage-card:not([hidden])').count(), 1);
  assert.equal(await page.locator('.staff-manage-page a[data-page="system-admin-staff"]').getAttribute('aria-disabled'), 'true');
  assert.equal(await page.evaluate(() => getAllowedPagesForCurrentState().has('staff-manage')), true);
  await page.evaluate(() => { granted = ['login','meeting-room-staff']; updateNavVisibility(true); updateNavForStaff(staffAuthUser); });
  assert.equal(await page.locator('.staff-manage-card:not([hidden])').count(), 0);
  assert.equal(await page.evaluate(() => getAllowedPagesForCurrentState().has('staff-manage')), false);
  await page.evaluate(() => { granted = ['login','content-news-staff']; staffViewMode = 'normal'; updateNavVisibility(true); });
  assert.equal(await page.evaluate(() => getAllowedPagesForCurrentState().has('staff-manage')), false);
  await page.evaluate(() => { staffViewMode = 'staff'; updateNavVisibility(true); updateNavForStaff(staffAuthUser); });
  for (const width of [1280, 820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const columns = await page.locator('.staff-manage-group:not([hidden]) .staff-manage-grid').first().evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    assert.equal(columns, width === 1280 ? 3 : width === 820 ? 2 : 1);
    const positions = await page.locator('.staff-manage-group:not([hidden])').evaluateAll(groups => groups.map(group => group.getBoundingClientRect().left));
    assert.equal(new Set(positions).size, 1);
  }
  assert.equal(await page.locator('.staff-manage-group:not([hidden])').count(), 3);
  assert.equal(await page.locator('.staff-manage-link[aria-disabled="true"]').count(), await page.locator('.staff-manage-link').count() - 1);
  assert.equal(await page.locator('.staff-manage-link[aria-disabled="true"][href]').count(), 0);
  await page.evaluate(() => { granted = ['login','content-news-staff','content-documents-staff']; updateNavVisibility(true); updateNavForStaff(staffAuthUser); });
  assert.equal(await page.locator('.staff-manage-link[aria-disabled="false"]').count(), 2);
  await page.evaluate(() => { granted = ['login','content-news-staff']; updateNavVisibility(true); updateNavForStaff(staffAuthUser); });
  assert.equal(await page.locator('a[data-page="content-documents-staff"]').first().getAttribute('href'), null);
  const manageEntry = page.locator('#mobileMenu a[data-page="staff-manage"]');
  assert.equal(await manageEntry.count(), 1);
  assert.equal(await manageEntry.getAttribute('href'), '#staff-manage');
  assert.equal(await manageEntry.evaluate(el => el.closest('details')), null);
  assert.equal(await manageEntry.evaluate(el => el.closest('.mobile-menu-group').querySelector('summary')), null);
  const mobileWork = page.locator('#mobileMenu [data-mobile-nav="staff"] a[data-page="account-work"]');
  assert.equal(await mobileWork.count(), 1);
  assert.equal(await page.locator('#mobileMenu [data-mobile-nav="general"]').first().evaluate(el => el.style.display), 'none');
  assert.equal(await page.locator('[data-mobile-bottom-nav="staff"] a[data-page="staff-approval"]').count(), 0);
  const staffShortcuts = page.locator('[data-mobile-bottom-nav="staff"] a');
  assert.deepEqual(await staffShortcuts.evaluateAll(links => links.map(link => [link.dataset.page, link.textContent.trim()])), [
    ['dashboard-staff', 'ภาพรวม'], ['budget-approval-staff', 'งบประมาณ'],
    ['borrow-assets-staff', 'ยืม–คืน'], ['meeting-room-staff', 'ห้องประชุม']
  ]);
  const init = await readFile('web/js/core/app.init.js', 'utf8');
  const breadcrumbSource = init.slice(init.indexOf('  const staffBreadcrumbs ='), init.indexOf('  const initHandoverDirectory ='));
  await page.addScriptTag({ content: breadcrumbSource });
  assert.equal(await page.locator('[data-page="content-news-staff"].page-view .staff-breadcrumb a').getAttribute('href'), '#staff-manage');
  assert.equal(await page.locator('[data-page="account-work"].page-view .staff-breadcrumb a').getAttribute('href'), '#login');
  for (const link of await page.locator('.staff-manage-link').all()) {
    const destination = await link.getAttribute('data-page');
    const label = await link.locator('strong').textContent();
    const view = page.locator('.page-view[data-page="' + destination + '"]');
    assert.equal(await view.locator('h1.page-title').textContent(), label, destination);
    assert.equal(await view.locator('.staff-breadcrumb [aria-current="page"]').textContent(), label, destination);
  }
  await page.evaluate(() => {
    const link = document.querySelector('#desktopNavStaff > a[data-page="staff-manage"]');
    link.classList.add('has-staff-menu-count');
    const badge = document.createElement('span'); badge.className = 'staff-menu-count'; badge.textContent = '3'; link.append(badge);
  });
  assert.equal(await page.locator('#desktopNavStaff > a[data-page="staff-manage"]').evaluate(el => getComputedStyle(el).columnGap), '8px');
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.locator('[data-page="content-news-staff"].page-view .staff-breadcrumb').evaluate(el=>getComputedStyle(el).display), 'block');
  assert.equal(await page.locator('[data-page="content-news-staff"].page-view .staff-breadcrumb li:last-child').evaluate(el=>getComputedStyle(el).display), 'none');
  const queue = await readFile('web/js/features/account-work/app.account-work.js', 'utf8');
  for (const [service, destination] of [['staff','staff-approval'],['temporary','staff-temporary-access-staff'],['representative','org-representative-approval-staff']]) {
    const paths = queue.slice(queue.indexOf('const icons =')).match(new RegExp(service + ": '([^']+)'"))[1];
    assert.equal(await page.locator('.staff-manage-link[data-page="' + destination + '"] svg').evaluate(el => el.innerHTML.replaceAll('></circle>', '/>').replaceAll('></path>', '/>').replaceAll('></rect>', '/>')), paths);
  }
  if (process.argv.includes('--screenshots')) {
    await page.evaluate(() => {
      granted = ['login', 'dashboard-staff', 'budget-approval-staff', 'borrow-assets-staff', 'meeting-room-staff', 'treasurer-handover-staff'];
      isHeadStaffProfile = () => true;
      // The screenshot shows a head-staff menu; no backend is connected.
      window.sgcuSystemAdminAccess = { isAdmin: () => true };
      updateNavVisibility(true); updateNavForStaff(staffAuthUser);
      const header = document.querySelector('header.site-header');
      const hub = document.querySelector('.page-view[data-page="staff-manage"]');
      const main = document.createElement('main'); main.className = 'main';
      hub.classList.add('active'); main.append(hub);
      document.body.replaceChildren(header, main);
      document.body.className = '';
      document.querySelector('#userInfo').textContent = 'บัญชีของฉัน';
    });
    await page.locator('.site-logo-img').evaluate((el, data) => el.src = data, 'data:image/png;base64,' + (await readFile('web/img/icons/treasurer-icon-512.png')).toString('base64'));
    await page.addStyleTag({ content: readCssSource(new URL('../../web/css/style.css', import.meta.url)) });
    for (const width of [1280, 820, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: `/tmp/sgcu-staff-menu-${width}.png`, fullPage: true });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'No horizontal overflow at ' + width + ': ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth).map(el => [el.tagName, el.className, el.getBoundingClientRect().right]))));
    }
    await page.evaluate(() => {
      isHeadStaffProfile = () => false;
      window.sgcuSystemAdminAccess = { isAdmin: () => false };
      granted = ['login','content-news-staff','content-documents-staff'];
      updateNavVisibility(true); updateNavForStaff(staffAuthUser);
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.screenshot({ path: '/tmp/sgcu-staff-menu-limited.png', fullPage: true });
  }
  console.log('Staff hub: shared account menu, permission filtering, revocation, normal mode and responsive columns passed.');
} finally {
  await browser.close();
}
