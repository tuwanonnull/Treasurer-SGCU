(() => {
  const roles = {
    reviewer:{id:'1111111111', position:'ผู้ตรวจเอกสาร'},
    second:{id:'2222222222', position:'ผู้ตรวจเอกสาร'},
    head:{id:'3333333333', position:'เหรัญญิก'},
    secretary:{id:'4444444444', position:'เลขานุการฝ่ายเหรัญญิก'}
  };
  const year = '2569';
  const contacts = [[], ['', '', 'พลอย', 'ตัวอย่าง', 'พลอย', roles.reviewer.id], ['', '', 'ต้น', 'ตัวอย่าง', 'ต้น', roles.second.id]];
  function dateOffset(days) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return [date.getDate(), date.getMonth()+1, date.getFullYear()+543].join('/');
  }
  projects = [
    {code:'DEMO-01', name:'ค่ายอาสาพัฒนาชุมชน', closeChecker:'พลอย', advanceStatus:'ยังไม่เริ่มดำเนินการ', lastWorkDate:dateOffset(5), daysToDeadline:-2, closeDueDate:dateOffset(-5)},
    {code:'DEMO-02', name:'กีฬาสานสัมพันธ์', closeChecker:'ต้น', transferStatus:'โอนแล้ว', closeDueDate:dateOffset(-3)},
    {code:'DEMO-03', name:'นิทรรศการชมรมนิสิต', closeChecker:'', daysToDeadline:-1, closeDueDate:dateOffset(4)}
  ].map(project => ({year, orgName:'ฝ่ายกิจกรรมนิสิต', ...project}));
  isUserAuthenticated = true;
  projectsLoaded = true;
  selectedProjectSourceYear = year;
  projectSourceConfigs = [{year}];
  applyProjectContactRows(contacts, year);
  projectStatusContexts.staff = buildProjectStatusContext('Staff','staff');
  window.sgcuAuth = {auth:{}};
  window.openProjectModal = project => {
    document.getElementById('projectWorkTargetStatus').hidden = false;
    document.getElementById('projectWorkTargetStatus').textContent = [project.code, project.name, project.closeChecker || 'ยังระบุผู้รับผิดชอบไม่ได้'].join(' · ');
  };
  const showPage = () => {
    const target = location.hash === '#dashboard-staff' ? 'dashboard-staff' : 'account-work';
    document.querySelectorAll('.page-view').forEach(el => el.classList.toggle('active', el.dataset.page === target));
    if (target === 'dashboard-staff') refreshProjectStatus('staff');
  };
  window.sgcuTourNavigation = {navigate(page) {
    history.pushState(null, '', '#' + page);
    showPage();
  }};
  function applyRole() {
    const role = roles[document.getElementById('demo-role').value];
    const email = role.id + '@example.test';
    window.sgcuAuth.auth.currentUser = {email};
    lastProjectStatusRefreshSignatureByContext.staff = '';
    const rows = buildProjectWorkRows(projects, dashboardReviewerIndexes.get(year), {email,allProjectWork:managesAllProjectWork(role)}, new Set(Object.values(roles).map(item => item.id)));
    document.getElementById('live-work-status').textContent = '';
    window.sgcuWork.setLiveState(rows,true);
    showPage();
  }
  document.getElementById('demo-role').addEventListener('change', applyRole);
  for (const id of ['projectScopeStaff','longestOpenAssistantFilterStaff','longestOpenStatusFilterStaff']) {
    document.getElementById(id).addEventListener('change', () => refreshProjectStatus('staff'));
  }
  window.addEventListener('hashchange', showPage);
  applyRole();
})();
