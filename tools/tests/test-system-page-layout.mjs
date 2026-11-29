import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { readCssSource } from '../lib/source-includes.mjs';
const source = await readFile('web/partials/dashboard-staff.html', 'utf8');
const activity = source.slice(source.indexOf('<section class="page-view" data-page="activity-log-staff">'), source.indexOf('<section class="page-view" data-page="visitor-stats-staff">'));
const health = source.slice(source.indexOf('<section class="page-view" data-page="system-data-staff">'), source.indexOf('<section class="page-view" data-page="activity-log-staff">'));
const meeting = await readFile('web/partials/meeting-room-staff.html', 'utf8');
const css = await readCssSource(new URL('../../web/css/style.css', import.meta.url));
const browser = await chromium.launch();
try {
 const page = await browser.newPage({viewport:{width:1280,height:900}});
 await page.route('**/*', route => route.abort());
 await page.setContent(`<style>${css}body{display:block;padding:20px}.page-view{display:block!important}.section-appear{opacity:1!important;transform:none!important;filter:none!important}*{animation:none!important;transition:none!important}</style>${activity}${health}${meeting}`);
 const audit = page.locator('#dashboardStaffAuditPanel .panel-header');
 const reference = page.locator('#staffMeetingAll .panel-header');
 const offsets = loc => loc.evaluate(el => {
  const top=el.getBoundingClientRect().top;
  return ['.panel-title','.panel-caption'].map(sel=>{
   const node=el.querySelector(sel),rect=node.getBoundingClientRect(),style=getComputedStyle(node);
   return {top:rect.top-top,height:rect.height,fontSize:style.fontSize};
  });
 });
 assert.deepEqual(await offsets(audit),await offsets(reference),'Panel title and caption match meeting request panel');
 assert.deepEqual(await offsets(page.locator('.system-health-panel .panel-header')),await offsets(reference),'Health Check title and caption match the reference');
 const controls = page.locator('.system-page-filters > .filter-group:not(.filter-search)');
 const tops=await controls.evaluateAll(els=>els.map(el=>el.getBoundingClientRect().top));
 assert.ok(tops.every(y=>y===tops[0]));
 await page.locator('[data-page="meeting-room-staff"]').evaluate(el=>el.remove());
 for(const width of [1280,390]) {
  await page.setViewportSize({width,height:900});
  assert.equal(await page.locator('#dashboardAuditLogSearchInput').evaluate(el=>el.getBoundingClientRect().right<=innerWidth),true);
  await page.screenshot({path:`/tmp/treasurer-activity-${width}.png`,fullPage:true});
 }
 console.log('System page layout: reference panel title/caption spacing, aligned filters and mobile width passed.');
} finally {await browser.close();}
