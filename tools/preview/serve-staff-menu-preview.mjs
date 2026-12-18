import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { readCssSource } from '../lib/source-includes.mjs';

const root = new URL('../../web/', import.meta.url);
const source = await readFile(new URL('js/features/project/app.sorting-auth.js', root), 'utf8');
const sync = source.match(/function syncDesktopNavGroupVisibility\(\)[\s\S]*?\n\}/)[0];
const hub = (await readFile(new URL('partials/staff-manage.html', root), 'utf8')).replace('class="page-view"', 'class="page-view active"');
const css = readCssSource(new URL('css/style.css', root)) + '\n' + readCssSource(new URL('css/components/theme-preview.css', root));
const html = `<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ทดลองเมนูจัดการ</title><style>${css}
.preview-controls{max-width:960px;margin:24px auto 20px;padding:16px;display:flex;align-items:center;flex-wrap:wrap;gap:12px;border-bottom:1px solid var(--color-border)}
.preview-controls label{font-size:13px}.preview-controls select{padding:8px;border:1px solid var(--color-border);border-radius:8px;background:var(--color-surface);color:var(--color-text)}
.preview-note{width:100%;margin:0;font-size:12px;color:var(--color-text-muted)}
#preview-status{max-width:960px;margin:16px auto;padding:0 16px;font-size:13px;min-height:24px}
</style><body><div class="preview-controls"><label for="preview-role">สิทธิ์จำลอง</label><select id="preview-role"><option value="content" selected>สตาฟดูแลเนื้อหา · 2 เมนู</option><option value="news">สตาฟข่าวสาร · 1 เมนู</option><option value="system">สตาฟตรวจระบบ · 3 เมนู</option><option value="all">ผู้ดูแล · ทุกเมนู</option></select><button class="btn-ghost" id="preview-theme">สลับธีม</button><p class="preview-note">ตัวอย่างหน้าตาและสิทธิ์จำลอง ไม่เชื่อมต่อหรือแก้ไขข้อมูลจริง</p></div><main class="main">${hub}</main><p id="preview-status" role="status"></p><script>
let selection = 'content';
const roles = {content:['content-news-staff','content-documents-staff'],news:['content-news-staff'],system:['visitor-stats-staff','activity-log-staff','system-data-staff']};
function getAllowedPagesForCurrentState(){return new Set(['staff-manage',...(selection === 'all' ? [...document.querySelectorAll('.staff-manage-link')].map(el=>el.dataset.page) : roles[selection])]);}
${sync}
document.getElementById('preview-role').addEventListener('change',event=>{selection=event.target.value;syncDesktopNavGroupVisibility();document.getElementById('preview-status').textContent='';});
document.getElementById('preview-theme').addEventListener('click',()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';});
document.querySelectorAll('.staff-manage-link').forEach(link=>link.addEventListener('click',event=>{event.preventDefault();if(link.getAttribute('aria-disabled')==='true')return;document.getElementById('preview-status').textContent='เปิดเมนูได้: '+link.querySelector('strong').textContent+' (ตัวอย่าง ไม่มีการโหลดข้อมูลจริง)';}));
syncDesktopNavGroupVisibility();
</script></body></html>`;
const server = http.createServer((req, res) => {
  if (req.method !== 'GET' || req.url !== '/') { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
});
server.listen(Number(process.env.PORT || 4311), '127.0.0.1', () => console.log(`Staff menu preview: http://127.0.0.1:${process.env.PORT || 4311}/`));
