import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../../web/js/core/app.audit-log.js',import.meta.url),'utf8');
const nodes=new Map(),calls=[];
const node=id=>{if(!nodes.has(id))nodes.set(id,{dataset:{},value:'',hidden:false,textContent:'',innerHTML:'',events:{},addEventListener(event,fn){this.events[event]=fn;},focus(){}});return nodes.get(id);};
for(const id of ['dashboardAuditLogBody','dashboardAuditLogReloadBtn','dashboardAuditLogStatus','dashboardAuditLogPagination','dashboardAuditLogPaginationSummary','dashboardAuditLogPageLabel','dashboardAuditLogPrevPageBtn','dashboardAuditLogNextPageBtn','dashboardAuditLogExportCsvBtn','dashboardAuditLogTypeFilter','dashboardAuditLogStartDate','dashboardAuditLogEndDate','dashboardAuditLogSearchInput','dashboardAuditLogSearchClear','dashboardAuditLogEntityId'])node(id);
const rows=Array.from({length:305},(_,n)=>({id:'event-'+n,data:()=>({action:'booking.created',entityType:'meetingRoomBooking',entityId:n>=300?'target':'another-'+n,after:{status:'pending'},actorDisplayName:'Member',timestamp:new Date(2030,0,1,0,0,305-n)})}));
let release;
const f={db:{},collection:(_db,name)=>name,where:(key,op,value)=>({key,op,value}),orderBy:key=>({order:key}),limit:n=>({limit:n}),startAfter:doc=>({cursor:doc.id}),query:(collection,...constraints)=>({collection,constraints}),getDocs:async q=>{calls.push(q);let docs=rows.filter(row=>q.constraints.every(c=>!c.key||row.data()[c.key]===c.value));const cursor=q.constraints.find(c=>c.cursor);if(cursor)docs=docs.slice(docs.findIndex(d=>d.id===cursor.cursor)+1);const limit=q.constraints.find(c=>c.limit);if(limit)docs=docs.slice(0,limit.limit);if(q.constraints.some(c=>c.value==='delayed'))await new Promise(r=>{release=r;});return {docs,forEach:fn=>docs.forEach(fn)};}};
let tick;
let activePage = true;
const document = {getElementById:id=>nodes.get(id)||null, querySelector:()=>activePage, hidden:false};
const window={setInterval(fn, ms){assert.equal(ms, 30000);assert.equal(tick, undefined);tick=fn;},sgcuFirestore:f,sgcuCsvExport:{download:payload=>{window.exported=payload;}}};
vm.runInNewContext(source,{window,document,console,Date,Intl,renderListEmptyState:()=>'',setTimeout});
const flush=()=>new Promise(resolve=>setImmediate(resolve));
window.sgcuAuditLog.initDashboard();await flush();
assert.ok(!node('dashboardAuditLogBody').innerHTML.includes('รหัส: target'));
window.sgcuAuditLog.initDashboard();
const initialReads = calls.length;
document.hidden = true;
tick();
document.hidden = false;
activePage = false;
tick();
activePage = true;
assert.equal(calls.length, initialReads);
rows.unshift({id:'new-event',data:()=>({...rows[1].data(),entityId:'new'})});
tick();
await flush();
assert.equal(window.__sgcuAuditLogRows[0].id,'new-event');
node('dashboardAuditLogNextPageBtn').events.click();
await flush();
const pageTwoReads = calls.length;
const pageTwoCursor = calls.at(-1).constraints.find(c=>c.cursor).cursor;
tick();
assert.equal(calls.length,pageTwoReads);
const search = node('dashboardAuditLogSearchInput');
search.value = 'another';
search.events.input();
node('dashboardAuditLogReloadBtn').events.click();
await flush();
assert.equal(calls.length,pageTwoReads+1);
assert.equal(calls.at(-1).constraints.find(c=>c.cursor).cursor,pageTwoCursor);
assert.equal(node('dashboardAuditLogPageLabel').textContent,'หน้า 2');
assert.equal(search.value,'another');
node('dashboardAuditLogPrevPageBtn').events.click();
tick();
assert.equal(calls.length,pageTwoReads+1);
search.value = '';
search.events.input();
const input=node('dashboardAuditLogEntityId');input.value='target';input.events.change();await flush();
assert.ok(calls.at(-1).constraints.some(c=>c.key==='entityId'&&c.value==='target'));assert.ok(node('dashboardAuditLogBody').innerHTML.includes('รหัส: target'));
input.value='delayed';input.events.change();await flush();input.value='target';input.events.change();await flush();release();await flush();assert.ok(node('dashboardAuditLogBody').innerHTML.includes('รหัส: target'),'stale response must not replace current search');
node('dashboardAuditLogSearchClear').events.click();await flush();assert.ok(!calls.at(-1).constraints.some(c=>c.key==='entityId'));assert.equal(input.value,'');
console.log('Audit history: exact entity query beyond first 100, stale response protection and clear/reset passed.');

const originalGetDocs = f.getDocs;
let missingIndex = true;
f.getDocs = async q => {
  if (missingIndex && q.constraints.some(c => c.key === 'entityId') && q.constraints.some(c => c.order)) {
    throw Object.assign(new Error('The query requires an index'), {code: 'failed-precondition'});
  }
  return originalGetDocs(q);
};
rows.push(...Array.from({length:205},(_,n)=>({id:'fallback-'+n,data:()=>({action:'booking.created',entityId:'fallback',timestamp:new Date(2030,0,2,0,0,n)})})));
input.value='fallback';input.events.change();await flush();
assert.equal(window.__sgcuAuditLogRows.length,100);
assert.equal(window.__sgcuAuditLogRows[0].id,'fallback-204');
assert.equal(node('dashboardAuditLogStatus').textContent,'');
node('dashboardAuditLogNextPageBtn').events.click();await flush();
assert.equal(window.__sgcuAuditLogRows[0].id,'fallback-104');
node('dashboardAuditLogNextPageBtn').events.click();await flush();
assert.equal(window.__sgcuAuditLogRows.length,5);
assert.equal(node('dashboardAuditLogNextPageBtn').disabled,true);
node('dashboardAuditLogExportCsvBtn').events.click();await flush();
assert.equal(window.exported.rows.length,205);
node('dashboardAuditLogStartDate').value='2030-01-03';node('dashboardAuditLogStartDate').events.change();await flush();
assert.equal(window.__sgcuAuditLogRows.length,0);
missingIndex=false;
console.log('Audit history: missing-index fallback, chronological pagination, full entity export and date filtering passed.');
const errors=[];
const originalConsoleError=console.error;
let deniedCalls=0;
try {
  console.error=(...args)=>errors.push(args);
  f.getDocs=async()=>{deniedCalls++;throw Object.assign(new Error('Denied'),{code:'permission-denied'});};
  input.value='denied';input.events.change();await flush();
  assert.equal(deniedCalls,1,'permission errors must not trigger fallback');
  assert.equal(node('dashboardAuditLogStatus').textContent,'บัญชีนี้ยังไม่มีสิทธิ์อ่าน ประวัติการทำรายการ');
} finally { console.error=originalConsoleError; }

f.getDocs = originalGetDocs;
node('dashboardAuditLogSearchClear').events.click();
await flush();
const booking = {entityType:'meetingRoomBooking', action:'booking.created', after:{roomName:'A', status:'pending'}};
for (const [event, expected, badge] of [
  [booking, 'สถานะเริ่มต้น', 'รออนุมัติ'],
  [{...booking, action:'booking.status_updated', before:{status:'approved'}}, 'อนุมัติแล้ว →', 'รออนุมัติ'],
  [{...booking, action:'booking.edited', before:{status:'pending',roomName:'B'}}, '', ''],
  [{entityType:'authEmailAccess', action:'staff.auth_access.upsert', before:{active:true}, after:{active:false}}, 'เปิดใช้งาน →', 'ปิดใช้งาน']
]) {
  window.sgcuAuditLog.renderRows([event]);
  const html = node('dashboardAuditLogBody').innerHTML;
  const action = html.match(/data-label="การกระทำ">([\s\S]*?)<\/td>/)[1];
  const detail = html.match(/data-label="รายการ">([\s\S]*?)<\/td>/)[1];
  assert.equal(action.includes('dashboard-audit-status-change'), Boolean(badge));
  assert.ok(action.includes(expected) && action.includes(badge));
  assert.ok(!detail.includes('สถานะ:'));
  if (event.entityType === 'meetingRoomBooking') assert.ok(detail.includes('ห้อง: A'));
}
