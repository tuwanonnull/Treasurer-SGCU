import http from 'node:http';
import fs from 'node:fs/promises';
import { readCssSource } from '../lib/source-includes.mjs';
const base = new URL('../../', import.meta.url);
async function renderPreview() {
const [html, css, script, usersScript] = await Promise.all([
  fs.readFile(new URL('web/partials/dashboard-staff.html', base), 'utf8'),
  readCssSource(new URL('web/css/style.css', base)),
  fs.readFile(new URL('web/js/core/app.visitor-stats.js', base), 'utf8'),
  fs.readFile(new URL('web/js/core/app.visitor-users.js', base), 'utf8')
]);
const panel = html.slice(html.indexOf('<section class="page-view" data-page="visitor-stats-staff">')).replace('class="page-view"', 'class="page-view active"');
const mock = `const previewOptions = new URLSearchParams(location.search);
window.sgcuAuth = { auth: { currentUser: { uid: 'preview' } } };
window.sgcuTourAccount = () => ({pages:['visitor-stats-staff']});
window.sgcuVisitorUsers = {
  read: async ({search='',dateField='lastSignInAt',startDate='',endDate='',cursor=null,pageSize=50} = {}) => {
    const delay = Math.min(10000, Math.max(0, Number(previewOptions.get('delay')) || 0));
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    const rows = Array.from({length:123},(_,i)=>({uid:'demo-account-'+String(i+1).padStart(3,'0'),email:'student'+(i+1)+'@example.com',displayName:'ผู้ใช้งานตัวอย่าง '+(i+1),createdAt:'2026-10-01T03:00:00Z',lastSignInAt:'2026-11-29T09:00:00Z',disabled:false}))
      .filter(row => (!search || [row.email,row.displayName,row.uid].some(value=>value.toLowerCase().includes(search.toLowerCase()))) &&
        (!startDate||Date.parse(row[dateField])>=Date.parse(startDate+'T00:00:00+07:00')) &&
        (!endDate||Date.parse(row[dateField])<Date.parse(endDate+'T00:00:00+07:00')+86400000));
    const offset=Number(cursor||0),next=offset+pageSize;
    return {rows:rows.slice(offset,next),more:next<rows.length,cursor:next<rows.length?String(next):null};
  }
};
window.sgcuVisitorCounter = { getVisitorHistory: async (start, end) => {
  const visits = {}, unique = {};
  for (let i = 0; i < 61; i++) {
    const date = new Date(end + 'T00:00:00Z'); date.setUTCDate(date.getUTCDate() - i);
    const key = date.toISOString().slice(0,10);
    visits[key] = 24 + (i * 17 + 23) % 120;
    if (i < 7) unique[key] = Math.round(visits[key] * 0.6);
  }
  return { visits, unique, allTime: 4260, todayVisits: 47, todayUnique: 28 };
}};`;
const page = `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>พรีวิวสถิติการเข้าใช้งาน</title><link rel="stylesheet" href="/css/components/table-preview-fonts.css"><link rel="stylesheet" href="/css/components/theme-preview.css"><style>${css}\nbody{display:block;overflow:auto}main{max-width:1100px;margin:24px auto;padding:16px}#systemVisitorPanel{display:block}</style></head><body><main><p>พรีวิวด้วยข้อมูลจำลอง — ไม่บันทึกหรืออ่านสถิติจริง</p><nav aria-label="ตัวเลือกพรีวิว" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px"><a class="btn-ghost" href="/?view=users">ข้อมูลปกติ</a><a class="btn-ghost" href="/?view=users&empty=1">Empty state</a><a class="btn-ghost" href="/?view=users&delay=3000">Skeleton · โหลด 3 วินาที</a></nav>${panel}</main><script>${mock}</script><script>${script}</script><script>${usersScript}</script><script>document.addEventListener('DOMContentLoaded', () => { window.dispatchEvent(new CustomEvent('sgcu:page-active', {detail:{page:'visitor-stats-staff'}})); if (previewOptions.get('empty') === '1') document.getElementById('visitorUsersSearch').value = 'ไม่พบ'; if (previewOptions.get('view') === 'users') document.querySelector('[data-visitor-view=users]').click(); });</script></body></html>`;
return page;
}
http.createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const isFont = /^\/fonts\/table-preview\/font-[0-5]\.ttf$/.test(pathname);
    const isStyle = ['/css/components/table-preview-fonts.css', '/css/components/theme-preview.css'].includes(pathname);
    if (isFont || isStyle) {
      const body = await fs.readFile(new URL(`web${pathname}`, base));
      res.writeHead(200, { 'Content-Type': isFont ? 'font/ttf' : 'text/css; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(body);
    }
    if (pathname !== '/') { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(await renderPreview());
  } catch {
    res.writeHead(500); res.end('Preview unavailable');
  }
}).listen(4182, '127.0.0.1', () => console.log('Visitor statistics preview: http://127.0.0.1:4182/'));
