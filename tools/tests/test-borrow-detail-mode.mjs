import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { readScriptSource } from '../lib/source-includes.mjs';

const source = await readScriptSource(new URL('../../web/js/features/borrow/app.borrow-assets.js', import.meta.url));
function section(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, start);
  return source.slice(from, to);
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setContent(`
    <main class="page-view active" data-page="borrow-assets"></main>
    <table><tbody id="mine"></tbody><tbody id="queue"></tbody><tbody id="history"></tbody></table>
    <div id="cards"></div>
  `);
  await page.addScriptTag({ content: `
    const [myRequestsTableBody, myRequestsCardsEl, staffQueueTableBody, staffHistoryTableBody] =
      ['mine','cards','queue','history'].map(id => document.getElementById(id));
    const BORROW_REQUEST_COLLECTION = 'borrowAssetRequests';
    const [STATUS_PENDING, STATUS_APPROVED, STATUS_RECEIVED, STATUS_REJECTED, STATUS_CANCELLED, STATUS_RETURNED] = [1,2,3,4,5,6];
    const borrowRequests = [{id:'one', sourceCollection:BORROW_REQUEST_COLLECTION, status:1,
      assets:[{name:'Test',qty:2}], staffNote:'Note', requesterEmail:'me@example.test'}];
    const safeEscape = String, formatStudentId = String, formatDate = String, statusBadge = String;
    const matchesCurrentAccountEmail = email => email === 'me@example.test';
    let staffAuthUser = {}, staffViewMode = 'staff', lastBorrowStaffAccessResult = {ok:true};
    for (const container of [myRequestsTableBody, staffQueueTableBody, staffHistoryTableBody]) {
      container.innerHTML = '<tr data-request-id="one" tabindex="0"><td>Open</td></tr>';
    }
    myRequestsCardsEl.innerHTML = '<article data-request-id="one" tabindex="0">Open</article>';
    ${section('  const hasStaffPermission =', '  const toYmd =')}
    ${section('  const getBorrowRequestByKey =', '  const renderBorrowRequests =')}
    ${section('  if (staffQueueTableBody) {\n    staffQueueTableBody.addEventListener', '  myRequestsExportCsvBtn?.')}
  ` });
  const modal = page.locator('#borrowRequestDetailModal');
  async function check(editable) {
    assert.equal(await modal.getAttribute('aria-hidden'), 'false');
    assert.equal(await modal.locator('#borrowRequestDetailApplyStatus').count(), Number(editable));
    assert.equal(await modal.locator('.borrow-request-asset-qty-input').count(), Number(editable));
    assert.equal(await modal.locator('.borrow-detail-note').count(), Number(!editable));
    assert.equal(await modal.evaluate(el => el.classList.contains('is-staff-detail')), editable);
    await page.locator('#borrowRequestDetailClose').click();
  }
  for (const selector of ['#mine tr', '#cards article']) {
    await page.locator(selector).click();
    await check(false);
    await page.locator(selector).press('Enter');
    await check(false);
  }
  assert.equal(await page.evaluate(() => window.sgcuWorkOpeners['borrow-assets-staff']('one')), false);
  await page.evaluate(() => window.sgcuWorkOpeners['borrow-assets']('one'));
  await check(false);
  await page.evaluate(() => { document.querySelector('main').dataset.page = 'borrow-assets-staff'; });
  await page.locator('#queue tr').click();
  await check(true);
  await page.locator('#history tr').press('Enter');
  await check(true);
  await page.evaluate(() => window.sgcuWorkOpeners['borrow-assets-staff']('one'));
  await page.evaluate(() => { staffViewMode = 'normal'; });
  await page.locator('#borrowRequestDetailApplyStatus').click();
  await page.locator('#borrowRequestDetailClose').click();
  await page.locator('#queue tr').click();
  await check(false);
  await page.evaluate(() => { staffViewMode = 'staff'; lastBorrowStaffAccessResult = {ok:false}; });
  await page.locator('#queue tr').click();
  await check(false);
  await page.evaluate(() => { lastBorrowStaffAccessResult = {ok:true}; staffAuthUser = null; });
  await page.locator('#queue tr').click();
  await check(false);
  assert.deepEqual(errors, []);
  console.log('Borrow detail modes passed for personal requests, queue, history and work links.');
} finally {
  await browser.close();
}
