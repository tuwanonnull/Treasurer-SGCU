// This local view reads the manager's existing Firebase session. Selecting a
// reviewer changes only the queue and table filters in this document.
(() => {
  const $ = id => document.getElementById(id);
  const viewer = $('demo-role'), year = $('previewYear'), scope = $('previewScope');
  let books = [], staffIds = new Set(), generation = 0, profile = null, sessionUser = null;
  let stopProfile, loaded = false, loading = false;

  function clearView(message) {
    generation++;
    loading = loaded = false;
    books = [];
    staffIds.clear();
    projects = [];
    projectsLoaded = isUserAuthenticated = false;
    viewer.replaceChildren();
    year.replaceChildren();
    $('project-work-view').hidden = true;
    $('project-live-gate').hidden = false;
    $('gate-status').textContent = message;
    $('preview-account').textContent = sessionUser?.email ? 'บัญชีที่เข้าสู่ระบบ: ' + sessionUser.email : '';
    $('preview-account').hidden = !sessionUser?.email;
    $('project-login').hidden = !!sessionUser;
    $('projectAdvanceBlockedTableBodyStaff').replaceChildren();
    $('longestOpenTableBodyStaff').replaceChildren();
    window.sgcuWork.setLiveState([], false);
  }
  function authorized() {
    return sessionUser && sessionUser.uid === window.sgcuAuth?.auth.currentUser?.uid &&
      (window.sgcuSystemAdminAccess?.isAdmin(sessionUser.email) ||
        (retentionPositionIsActive(profile) && managesAllProjectWork(profile)));
  }
  function selectedBooks() {
    return year.value === 'all' && window.sgcuSystemAdminAccess?.isAdmin(sessionUser?.email)
      ? books : books.filter(book => book.year === year.value);
  }
  function syncAdminYear() {
    const allYears = Array.from(year.options).find(option => option.value === 'all');
    const admin = window.sgcuSystemAdminAccess?.isAdmin(sessionUser?.email);
    if (Boolean(allYears) === Boolean(admin)) return;
    if (admin) {
      year.add(new Option('ทุกปีการศึกษา', 'all'), 0);
      year.value = 'all';
    } else {
      allYears.remove();
    }
    updateViewerOptions();
    if (loaded) refreshQueue();
  }
  function updateViewerOptions() {
    const previous = viewer.selectedOptions[0]?.dataset.studentId;
    const allYears = year.value === 'all';
    viewer.replaceChildren(new Option(allYears ? 'แอดมิน · ทุกโครงการ' : 'ทุกโครงการ', 'all'));
    viewer.disabled = allYears;
    if (allYears) return;
    const [book] = selectedBooks();
    if (!book) return;
    const groups = new Map();
    for (const contact of book.contacts) {
      const manager = ['เหรัญญิก', 'เลขานุการฝ่ายเหรัญญิก'].includes(contact.title);
      const name = contact.name || contact.nick;
      if (!name || (!manager && !/^\d{10}$/.test(contact.id))) continue;
      const label = manager ? contact.title : 'ผู้ตรวจเอกสาร';
      if (!groups.has(label)) groups.set(label, document.createElement('optgroup'));
      const option = new Option(manager ? contact.title + ' · ' + name : name,
        manager ? label + ':' + (contact.id || name) : contact.id);
      if (manager) option.dataset.scope = 'all';
      option.dataset.studentId = contact.id;
      groups.get(label).append(option);
    }
    for (const label of ['เหรัญญิก', 'เลขานุการฝ่ายเหรัญญิก', 'ผู้ตรวจเอกสาร']) {
      const group = groups.get(label);
      if (group) { group.label = label; viewer.append(group); }
    }
    if (previous) {
      const match = Array.from(viewer.options).find(option => option.dataset.studentId === previous);
      if (match) viewer.value = match.value;
    }
  }
  function refreshDashboard() {
    selectedProjectSourceYear = year.value;
    projects = selectedBooks().flatMap(book => book.projects.filter(project =>
      scope.value === 'all' || book.reviewers.get(normalizeProjectReviewer(project.closeChecker)) === viewer.value));
    lastProjectStatusRefreshSignatureByContext.staff = '';
    refreshProjectStatus('staff');
  }
  function showPage() {
    if (!loaded || !authorized()) return;
    const page = location.hash === '#dashboard-staff' ? 'dashboard-staff' : 'account-work';
    document.querySelectorAll('.page-view').forEach(el => el.classList.toggle('active', el.dataset.page === page));
    if (page === 'dashboard-staff') refreshDashboard();
  }
  function refreshQueue() {
    if (!loaded || !authorized()) return;
    const all = viewer.value === 'all' || viewer.selectedOptions[0]?.dataset.scope === 'all';
    scope.options[1].disabled = all;
    if (all) scope.value = 'all';
    const rows = selectedBooks().flatMap(book => buildProjectWorkRows(book.projects, book.reviewers,
      {allProjectWork:all, email:sessionUser.email}, staffIds, all ? '' : viewer.value));
    $('live-work-status').textContent = '';
    window.sgcuWork.setLiveState(rows, true);
    showPage();
  }
  window.sgcuTourNavigation = {navigate(page) {
    if (!authorized() || !loaded) throw Error('Access unavailable');
    history.pushState(null, '', '#' + page);
    showPage();
  }};
  const focusIssue = window.focusProjectWorkIssue;
  window.focusProjectWorkIssue = async (row, type) => {
    if (!authorized() || !loaded) throw Error('Access unavailable');
    if (year.value !== row.year) {
      year.value = row.year;
      updateViewerOptions();
      refreshQueue();
    }
    refreshDashboard();
    await focusIssue(row, type, false);
  };
  window.openProjectModal = project => {
    if (!authorized()) return;
    $('projectWorkTargetStatus').hidden = false;
    $('projectWorkTargetStatus').textContent = [project.code, project.name, project.closeChecker || 'ยังระบุผู้รับผิดชอบไม่ได้'].join(' · ');
  };

  async function loadBooks(f, collection) {
    if (loading || loaded || !authorized()) return;
    loading = true;
    const run = generation;
    $('gate-status').textContent = 'กำลังโหลดโครงการและรายชื่อผู้ตรวจจากชีทจริง…';
    try {
      const [data, roster] = await Promise.all([
        loadStaffProjectWorkbooks({includeYearContacts:true}).catch(() => { throw Error('workbooks'); }),
        f.getDocsFromServer(f.collection(f.db, collection)).catch(() => { throw Error('roster'); })
      ]);
      if (run !== generation || !authorized()) return;
      if (!data.books.length && data.missing.length) throw Error('workbooks');
      books = data.books;
      staffIds = new Set(roster.docs.filter(doc => !doc.data().retentionNoActivePositions)
        .map(doc => projectStudentId(doc.data().email || doc.id)).filter(Boolean));
      for (const value of [...new Set(books.map(book => book.year))].sort().reverse()) year.add(new Option(value, value));
      syncAdminYear();
      updateViewerOptions();
      projectStatusContexts.staff = buildProjectStatusContext('Staff','staff');
      projectsLoaded = isUserAuthenticated = loaded = true;
      $('project-live-gate').hidden = true;
      $('project-work-view').hidden = false;
      const message = $('live-preview-message');
      message.textContent = data.missing.length ? 'โหลดข้อมูลไม่ครบ ปี ' + data.missing.join(', ') : '';
      message.hidden = !message.textContent;
      refreshQueue();
    } catch (error) {
      if (run === generation) clearView(error.message === 'roster' ? 'อ่านรายชื่อจากทะเบียนสตาฟไม่สำเร็จ กรุณากดโหลดใหม่' :
        error.message === 'workbooks' ? 'อ่านชีทโครงการไม่สำเร็จ กรุณากดโหลดใหม่' : 'แสดงรายการไม่สำเร็จ กรุณากดโหลดใหม่');
    } finally { if (run === generation) loading = false; }
  }
  async function start() {
    await import('/js/integrations/app.firebase-bootstrap.js');
    const auth = window.sgcuAuth, f = window.sgcuFirestore;
    const path = window.sgcuPeopleLayout.collection('staffProfiles');
    let profileStatus;
    function syncAccess() {
      if (!sessionUser) return;
      if (authorized()) {
        if (loaded) syncAdminYear();
        else void loadBooks(f, path);
      }
      else clearView(profileStatus);
    }
    window.addEventListener('sgcu:system-admin-updated', syncAccess);
    auth.onAuthStateChanged(auth.auth, user => {
      stopProfile?.();
      profile = null;
      sessionUser = user;
      profileStatus = 'กำลังตรวจสิทธิ์บัญชี…';
      clearView(user ? profileStatus : 'กดเข้าสู่ระบบด้วยบัญชีแอดมินระบบ เหรัญญิก หรือเลขานุการฝ่ายเหรัญญิก');
      if (!user?.email) return;
      syncAccess();
      stopProfile = f.onSnapshot(f.doc(f.db, path, user.email.toLowerCase()), {includeMetadataChanges:true}, snap => {
        if (sessionUser !== user) return;
        profile = snap.metadata.fromCache || snap.metadata.hasPendingWrites ? null : snap.data();
        profileStatus = snap.metadata.fromCache || snap.metadata.hasPendingWrites ? 'กำลังยืนยันสิทธิ์กับเซิร์ฟเวอร์…' :
          'มุมมองนี้เปิดให้แอดมินระบบ เหรัญญิก และเลขานุการฝ่ายเหรัญญิก';
        syncAccess();
      }, () => {
        if (sessionUser !== user) return;
        profile = null;
        profileStatus = 'ตรวจสิทธิ์สตาฟไม่สำเร็จ กรุณาโหลดใหม่';
        syncAccess();
      });
    });
  }
  $('reload-live').onclick = () => location.reload();
  viewer.onchange = refreshQueue;
  year.onchange = () => { updateViewerOptions(); refreshQueue(); };
  for (const id of ['previewScope','longestOpenAssistantFilterStaff','longestOpenStatusFilterStaff']) $(id).onchange = refreshDashboard;
  window.addEventListener('hashchange', showPage);
  window.setInterval(() => { if ((loaded || loading) && !authorized()) clearView('สิทธิ์การสลับผู้ตรวจสิ้นสุดแล้ว'); }, 1000);
  start().catch(() => clearView('เชื่อมต่อระบบบัญชีไม่สำเร็จ กรุณาโหลดใหม่'));
})();
