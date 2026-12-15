import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {recordView} from '../../functions/project-live/record-model.mjs';
import {validateRecordBackup} from '../../functions/project-live/record-store.mjs';
import {RECORD_FIELDS} from '../../functions/project-live/record-policy.mjs';
import {STATUS_GROUPS} from '../../functions/project-live/statuses.mjs';
import {filterLiveProjects} from '../../functions/project-live/query-filters.mjs';
const bundle=JSON.parse(await readFile(process.argv[2],'utf8')),data=validateRecordBackup(bundle),actor=Object.values(data.users).find(u=>u.role==='head');
const views=data.records.map(r=>recordView(r,actor,data.users)),base=process.env.PROJECT_PREVIEW_URL||'http://127.0.0.1:4175';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://fonts.googleapis.com/**',r=>r.abort());
 await page.route('**/api-record/head**',async route=>{
  const url=new URL(route.request().url()),action=url.pathname.split('/').at(-1);assert.equal(route.request().method(),'GET','production-shape test never writes');
  if(action==='followups'||action==='requests')return route.fulfill({json:{items:[],next:null}});
  if(action==='history')return route.fulfill({json:{audit:data.audit}});
  const result=filterLiveProjects(views,url.searchParams);
  return route.fulfill({json:{recordSchemaVersion:2,user:actor,pendingRequestsCount:0,datasetId:'local-verified-upgrade',projects:result.matched.slice(result.offset,result.offset+25),totalCount:views.length,matchedCount:result.matched.length,offset:result.offset,filterOptions:result.filterOptions,recordFields:RECORD_FIELDS,statusGroups:STATUS_GROUPS,moneyLabels:{O:'งบอนุมัติ',V:'ยอดโอน',W:'งบสุทธิ',AE:'เงินยืม',AJ:'ยอดใช้จริง',BC:'ยอดรับเพิ่ม / คืน',BE:'ยอดเบิกจริง',BF:'งบคงเหลือ'},assistantAccounts:[],requests:[]}});
 });
 await page.goto(base+'/?records=2');await page.locator('[data-live-id="projects"] button').first().click();
 const detail=page.locator('[data-live-id="modal"]');
 for(const theme of ['light','dark'])for(const width of [1280,390,320]){
  await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);await page.setViewportSize({width,height:844});
  for(const title of ['ข้อมูลและการอนุมัติ','โอนงบประมาณ','ยืมรองจ่าย','ปิดโครงการ']){
   await detail.getByRole('tab',{name:title,exact:true}).click();const panel=detail.getByRole('tabpanel',{name:title,exact:true});
   assert.equal(await panel.locator(':scope > header .project-live-section-actions button').count(),1);
   if(title==='ปิดโครงการ'){
    const selected=views.find(p=>p.id===new URL(page.url()).searchParams.get('project')),legacyCount=selected.legacyFollowups.filter(item=>['true','ติดตามแล้ว'].includes(String(item.value).trim().toLowerCase())).length;
    assert.equal(await panel.locator('.project-record-history-count').textContent(),(selected.followupCount+legacyCount)+' ครั้ง');
    assert.equal(await panel.locator('.project-record-legacy-history .project-record-follow-entry').count(),legacyCount);
    assert.doesNotMatch(await panel.locator('.project-record-history-card').textContent(),/\b(?:TRUE|FALSE)\b|AL:|AR:/);
   }
   await panel.getByRole('button',{name:'แก้ไขข้อมูล',exact:true}).click();const dialog=panel.locator('dialog[open]');await dialog.waitFor();
   assert.equal(await dialog.getByLabel('ส่วนที่ต้องการแก้ไข',{exact:true}).count(),0,'uses the preview editor, not the V1 action picker');
   assert.equal(await dialog.getByRole('button',{name:'เก็บฟอร์ม',exact:true}).count(),0);
   assert.equal(await dialog.getByRole('button',{name:'ตรวจสอบก่อนบันทึก',exact:true}).count(),1);
   assert.equal(await dialog.getByRole('button',{name:'ยืนยันบันทึก',exact:true}).count(),1);
   if(title==='ข้อมูลและการอนุมัติ'){
    assert.equal(await dialog.getByLabel('ฝ่ายที่รับผิดชอบโครงการ',{exact:true}).evaluate(el=>el.tagName),'SELECT');
    assert.equal(await dialog.getByLabel('ผู้รับผิดชอบโครงการ',{exact:true}).evaluate(el=>el.tagName),'SELECT');
    assert.ok(await dialog.locator('.project-record-links-field').isVisible());
   }
   await dialog.locator('.project-live-editors').evaluate(el=>el.scrollTop=el.scrollHeight);
   const footer=await dialog.locator(':scope > .project-live-form-footer').boundingBox();assert.ok(footer.y>=0&&footer.y+footer.height<=845);
   assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));await dialog.getByRole('button',{name:'ปิดหน้าต่างแก้ไข'}).click();await dialog.waitFor({state:'hidden'});
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 assert.deepEqual(errors,[]);console.log('PASS: verified production-shaped V2 records use the preview editor in all 4 tabs, 3 widths and both themes');
}finally{await browser.close();}
