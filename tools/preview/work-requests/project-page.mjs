import {readFile} from 'node:fs/promises';

export const projectPreviewScripts = [
  'core/app.core','core/app.helpers','core/app.student-id',
  'features/project/app.sorting-auth','features/project/app.project-work',
  'features/project/app.project-ui','features/project/app.charts','features/project/app.data',
  'features/account-work/app.account-work'
];

export async function renderProjectWorkPreview({live = false} = {}) {
  const partial = name => readFile(new URL('../../../web/partials/' + name + '.html', import.meta.url), 'utf8');
  const [work, dashboard] = await Promise.all([partial('account-work'), partial('dashboard-staff')]);
  const checks = dashboard.slice(dashboard.indexOf('<section id="projectStaffOpsPanelStaff"'), dashboard.indexOf('<section id="dashboardOverviewContentStaff"'));
  const closing = dashboard.slice(dashboard.indexOf('<div id="dashboardFollowupSectionStaff"'), dashboard.indexOf('</article>', dashboard.indexOf('<div id="dashboardFollowupSectionStaff"')) + '</article>'.length);
  const choices = live ? '' : `<option value="reviewer">ผู้ตรวจเอกสาร · พลอย</option><option value="second">ผู้ตรวจเอกสาร · ต้น</option>
      <option value="head">เหรัญญิก</option><option value="secretary">เลขานุการฝ่ายเหรัญญิก</option>`;
  const gate = live ? `<section id="project-live-gate" class="panel"><h1 class="page-title">ทดสอบมุมมองผู้ตรวจเอกสาร</h1>
    <p id="gate-status" role="status">กำลังตรวจบัญชี · ใช้บัญชีแอดมินระบบ เหรัญญิก หรือเลขานุการฝ่ายเหรัญญิก</p>
    <p id="preview-account" class="panel-caption" hidden></p>
    <a id="project-login" class="btn-ghost" href="/?previewLogin=project-work#login">เข้าสู่ระบบเพื่อเปิดพรีวิว</a>
    <button id="reload-live" class="btn-ghost" type="button">โหลดใหม่</button></section>` : '';
  return `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>ทดสอบงานโครงการ · Treasurer SGCU</title>
    <link rel="stylesheet" href="/css/style.css">
    <link rel="stylesheet" href="/css/components/theme-preview.css">
    <link rel="stylesheet" href="/css/pages/project-status-design.css">
    <link rel="stylesheet" href="/css/pages/account-work.css">
    <link rel="stylesheet" href="/css/components/search-field.css">
    <link rel="stylesheet" href="/project-preview.css"></head><body>
    <main class="project-work-demo">${gate}<div id="project-work-view" ${live ? 'hidden' : ''}>
      <header class="panel demo-controls">${live ? '<div class="filter-group"><label for="previewYear">ปีการศึกษา</label><select id="previewYear"></select></div>' : ''}<div class="filter-group"><label for="demo-role">${live ? 'ข้อมูลจริง · เลือกมุมมองผู้ตรวจ' : 'ทดสอบด้วยข้อมูลจำลอง'}</label>
      <select id="demo-role">${choices}</select></div>
      <nav aria-label="หน้าทดสอบ"><a class="btn-ghost" href="#account-work">งานและคำขอ</a> <a class="btn-ghost" href="#dashboard-staff">ภาพรวมโครงการ</a></nav></header>
      ${live ? '<p id="live-preview-message" role="status" hidden></p>' : ''}
      ${work}
      <section class="page-view" data-page="dashboard-staff"><div class="page"><h1 class="page-title">ภาพรวมโครงการ</h1>
      <div class="filter-group"><label for="${live ? 'previewScope' : 'projectScopeStaff'}">ผู้รับผิดชอบ</label><select id="${live ? 'previewScope' : 'projectScopeStaff'}">
      <option value="all">ทุกโครงการ</option><option value="mine">${live ? 'โครงการของผู้ตรวจที่เลือก' : 'โครงการที่ฉันรับผิดชอบ'}</option></select></div>
      <p id="projectWorkTargetStatus" role="status" hidden></p>${checks}${closing}</div></div></div></section>
    </div></main>
    ${live ? ['app.config','app.people-layout','app.system-layout','app.feature-loader'].map(name => `<script src="/js/core/${name}.js"></script>`).join('') : ''}
    <script src="/project-config.js"></script>
    ${projectPreviewScripts.map(name => '<script src="' + (live ? '/js/' : '/project-script/') + name + '.js"></script>').join('')}
    <script src="${live ? '/project-live-view.js' : '/project-preview.js'}"></script></body></html>`;
}
