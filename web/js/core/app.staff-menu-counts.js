/* The account work adapter owns the live queues. Keep only counts in navigation. */
(() => {
  let counts = new Map();
  let healthResult = null;
  const currentEmail = () => (window.sgcuAuth?.auth?.currentUser?.email || '').trim().toLowerCase();

  function renderHealthBadge() {
    const email = currentEmail();
    const result = email && healthResult?.email === email && window.sgcuSystemAdminAccess?.isAdmin(email)
      ? healthResult : null;
    const checkedAt = result ? new Date(result.checkedAt).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' }) : '';
    document.querySelectorAll('a[data-page="system-data-staff"]').forEach(link => {
      paintBadge(link, result?.count || 0, `ผลตรวจล่าสุด ${checkedAt} ที่ต้องตรวจแก้`);
      const summary = link.querySelector('[data-health-check-summary]');
      if (summary) summary.textContent = result
        ? `ตรวจล่าสุด ${checkedAt} · ${result.count ? `ต้องตรวจแก้ ${result.count} รายการ` : 'ไม่มีรายการที่ต้องตรวจแก้'}`
        : 'ยังไม่ได้ตรวจในรอบการใช้งานนี้';
    });
  }

  function paintBadge(target, count, label = 'รายการรอดำเนินการ') {
    let badge = target.querySelector(':scope > .staff-menu-count');
    if (!badge && !count) return;
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'staff-menu-count';
      target.classList.add('has-staff-menu-count');
      // Keep the text label last: mobile navigation animates its last span.
      if (target.classList.contains('mobile-bottom-item')) target.insertBefore(badge, target.lastElementChild);
      else target.append(badge);
    }
    target.classList.toggle('has-staff-menu-count', count > 0);
    badge.hidden = !count;
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.setAttribute('aria-label', `${label} ${count} รายการ`);
    badge.title = `${label} ${count} รายการ`;
  }

  function render() {
    renderHealthBadge();
    for (const page of counts.keys()) {
      document.querySelectorAll(`a[data-page="${page}"]`).forEach(link => paintBadge(link, counts.get(page) || 0));
    }
    const managementTotal = ['staff-approval', 'org-representative-approval-staff', 'staff-temporary-access-staff']
      .reduce((sum, page) => sum + (counts.get(page) || 0), 0);
    document.querySelectorAll('a[data-page="staff-manage"]').forEach(link => paintBadge(link, managementTotal));
    const staffTotal = [...counts.values()].reduce((sum, count) => sum + count, 0);
    const paintStaffTotal = target => paintBadge(target, staffTotal, 'งานสตาฟรอดำเนินการ');
    document.querySelectorAll('[data-staff-mode="staff"]:not(#work-panel [data-staff-mode])').forEach(paintStaffTotal);
    // These entry points remain visible in general mode, including mobile where
    // the desktop mode switch and staff navigation are hidden.
    document.querySelectorAll('#hamburgerBtn, [data-account-mobile-mode]').forEach(paintStaffTotal);
    const notice = document.getElementById('staffTemporaryAccessNotice');
    if (notice) {
      const pending = counts.get('staff-temporary-access-staff') || 0;
      notice.hidden = !pending;
      notice.textContent = `รออนุมัติ ${pending} รายการ`;
    }
    // Surface totals even while desktop dropdowns and mobile groups are closed.
    document.querySelectorAll('#desktopNavStaff .nav-group, .mobile-menu-group[data-mobile-nav="staff"]').forEach(group => {
      // The account group uses the actionable work queue, not all staff queues.
      if (group.querySelector('a[data-page="account-work"]')) return;
      const pages = new Set([...group.querySelectorAll('a[data-page]')].map(link => link.dataset.page));
      const total = [...pages].reduce((sum, page) => sum + (page === 'staff-manage' ? managementTotal : counts.get(page) || 0), 0);
      const toggle = group.querySelector('.nav-group-toggle, summary');
      if (toggle) paintBadge(toggle, total);
    });
  }

  window.sgcuSetStaffMenuCounts = next => {
    if (counts.size === next.size && [...next].every(([page, n]) => counts.get(page) === n)) return;
    counts = next;
    render();
  };
  window.sgcuSetHealthCheckCount = (count, email, checkedAt = Date.now()) => {
    if (!email || email !== currentEmail()) return;
    if (!Number.isFinite(checkedAt)) return;
    healthResult = { email, count: Math.max(0, Math.floor(Number(count) || 0)), checkedAt };
    renderHealthBadge();
  };
  window.addEventListener('sgcu:staff-auth-updated', () => {
    if (healthResult?.email !== currentEmail() || !window.sgcuSystemAdminAccess?.isAdmin(currentEmail())) healthResult = null;
    renderHealthBadge();
  });
  window.addEventListener('sgcu:page-active', render);
})();
