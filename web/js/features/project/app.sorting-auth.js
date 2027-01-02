// Filter state is needed during startup, before the project UI feature loads.
function getStaffProjectTrackingFilters() {
  return {
    status: document.getElementById("projectStatusFilterStaff")?.value || "all",
    scope: document.getElementById("projectScopeStaff")?.value || "all",
    advance: document.getElementById("projectAdvanceFilterStaff")?.value || "all",
    monthFrom: document.getElementById("projectMonthFromStaff")?.value || "",
    monthTo: document.getElementById("projectMonthToStaff")?.value || "",
    level: document.getElementById("projectCompareLevelStaff")?.value || "orgGroup",
    orgs: Array.from(document.querySelectorAll('#projectCompareOrgsStaff input:checked')).map((el) => el.value)
  };
}

/* Sorting + auth gating for Project Status */
const lastProjectStatusRefreshSignatureByContext = {
  public: "",
  staff: ""
};
const lastProjectStatusProjectsRefByContext = {
  public: null,
  staff: null
};
let activeStaffProjectCheckType = "advance";
let activeStaffProjectWorkflowTab = "checks";
let staffProjectWorkflowSpyReady = false;
let staffProjectWorkflowScrollSpyRaf = 0;
const lastStaffProjectCheckRows = {
  advance: [],
  transfer: []
};
const STAFF_FINANCE_OVERDUE_NOTIFY_HOUR = 7;
const STAFF_FINANCE_OVERDUE_NOTIFY_MINUTE = 30;
const STAFF_FINANCE_OVERDUE_NOTIFY_KEY = "sgcuStaffFinanceOverdueNotifiedDate";
let staffFinanceOverdueNotifyTimer = null;

function buildProjectStatusRefreshSignature(ctxKey) {
  const ctx = projectStatusContexts[ctxKey] || {};
  return [
    ctx.yearSelect?.value || "all",
    ctx.orgTypeSelect?.value || "all",
    ctx.orgSelect?.value || "all",
    (ctx.projectSearchInput?.value || "").trim().toLowerCase(),
    ctxKey === "staff" ? JSON.stringify(getStaffProjectTrackingFilters()) : "",
    (ctx.projectBudgetMinInput?.value || "").trim(),
    (ctx.projectBudgetMaxInput?.value || "").trim(),
    ctx.longestOpenAssistantFilterEl?.value || "all",
    ctx.longestOpenStatusFilterEl?.value || "all",
    document.querySelector("[data-longest-open-tab].is-active")?.dataset.longestOpenTab || "overdue",
    currentSort?.key || "",
    currentSort?.direction || "asc"
  ].join("||");
}

function sortProjects(projects, key, direction) {
  const sorted = [...projects];

  sorted.sort((a, b) => {
    let v1, v2;

    switch (key) {
      case "year":
        v1 = Number(a.year || 0);
        v2 = Number(b.year || 0);
        break;
      case "status":
        v1 = (getDisplayStatusForList(a).text || "").toString();
        v2 = (getDisplayStatusForList(b).text || "").toString();
        if (v1.localeCompare(v2, "th-TH") < 0) return direction === "asc" ? -1 : 1;
        if (v1.localeCompare(v2, "th-TH") > 0) return direction === "asc" ? 1 : -1;
        return 0;
      case "budget":
        v1 = Number(a.budget || 0);
        v2 = Number(b.budget || 0);
        break;
      default:
        return 0;
    }

    if (v1 < v2) return direction === "asc" ? -1 : 1;
    if (v1 > v2) return direction === "asc" ? 1 : -1;
    return 0;
  });

  return sorted;
}

function getVisibleProjectsForContext(ctxKey = activeProjectStatusContext) {
  setActiveProjectStatusContext(ctxKey);
  let filtered = filterProjects();

  if (currentSort && currentSort.key) {
    filtered = sortProjects(filtered, currentSort.key, currentSort.direction);
  }

  return filtered;
}

function getAllLoadedProjects() {
  return Array.isArray(projects) ? projects : [];
}

function syncProjectSortIndicators(ctxKey = activeProjectStatusContext) {
  const ctx = projectStatusContexts[ctxKey] || {};
  const ths = ctx.tableBodyEl?.closest("table")?.querySelectorAll("th.sortable") || [];
  ths.forEach((th) => {
    const isActive = currentSort?.key === th.dataset.sort;
    th.classList.toggle("sort-asc", isActive && currentSort.direction === "asc");
    th.classList.toggle("sort-desc", isActive && currentSort.direction === "desc");
    th.setAttribute(
      "aria-sort",
      isActive ? (currentSort.direction === "asc" ? "ascending" : "descending") : "none"
    );
  });
}

function refreshProjectStatus(ctxKey = activeProjectStatusContext) {
  if (!Array.isArray(projects)) return;

  setActiveProjectStatusContext(ctxKey);
  const ctx = projectStatusContexts[ctxKey];
  let didInitializeCharts = false;
  if (ctx && typeof Chart !== "undefined" && !ctx.chartsInitialized && typeof initCharts === "function") {
    initCharts(ctxKey);
    ctx.chartsInitialized = true;
    didInitializeCharts = true;
  }
  if (typeof initOrgTypeOptions === "function") initOrgTypeOptions();
  if (typeof initOrgOptions === "function") initOrgOptions();
  if (ctxKey === "staff") syncProjectComparisonOptions();
  const signature = buildProjectStatusRefreshSignature(ctxKey);
  if (
    !didInitializeCharts &&
    lastProjectStatusRefreshSignatureByContext[ctxKey] === signature &&
    lastProjectStatusProjectsRefByContext[ctxKey] === projects
  ) {
    syncProjectSortIndicators(ctxKey);
    syncChartsToContext(ctxKey);
    return;
  }

  const filtered = getVisibleProjectsForContext(ctxKey);
  if (ctxKey === "staff") {
    updateProjectOrgComparison(filtered);
    updatePastUnapprovedProjects(filtered);
    updateProjectFilterPresentation();
    const filters = getStaffProjectTrackingFilters();
    const result = document.getElementById("projectFilterResultsStaff");
    if (result) result.textContent = filters.monthFrom && filters.monthTo && filters.monthFrom > filters.monthTo
      ? "เดือนเริ่มต้นต้องไม่อยู่หลังเดือนสิ้นสุด"
      : filtered.length
      ? `พบ ${filtered.length} โครงการ`
      : "ไม่พบโครงการ · ลองล้างตัวกรอง";
    window.syncDashboardMobileActionBar?.();
  }
  const summary = updateSummaryCards(filtered);
  updateDashboardInsights(filtered, summary);
  updateTable(filtered);
  // Chart features are loaded on demand. Project data can finish loading before
  // those scripts, so
  // keep the table/summary refresh usable until the chart bundle is available.
  if (typeof updateClosureStatusChart === "function") updateClosureStatusChart(filtered);
  if (typeof updateProjectBudgetComparisonChart === "function") updateProjectBudgetComparisonChart(filtered);
  if (typeof updateApprovedBudgetPie === "function") {
    updateApprovedBudgetPie(filterProjects({ ignoreOrganization: true }));
  }
  if (typeof updateTrendLineChart === "function") updateTrendLineChart(filtered);
  if (ctxKey === "staff") {
    renderHomeKpis(filtered);
    updateStaffProjectOperationsPanel(filtered);
  }

  if (tableCaptionEl) {
    tableCaptionEl.textContent = ctxKey === "public"
      ? `ทั้งหมด ${filtered.length.toLocaleString("th-TH")} โครงการ`
      : `แสดง ${filtered.length} โครงการ`;
  }
  if (projectStatusContexts[ctxKey]?.projectExportCsvBtn) {
    projectStatusContexts[ctxKey].projectExportCsvBtn.disabled = filtered.length === 0 || !isUserAuthenticated;
  }

  lastProjectStatusRefreshSignatureByContext[ctxKey] = signature;
  lastProjectStatusProjectsRefByContext[ctxKey] = projects;
  syncProjectSortIndicators(ctxKey);
  syncChartsToContext(ctxKey);
  if (ctxKey === "staff") syncDashboardDesktopFilterState();
}

function resetProjectFilters(ctxKey = activeProjectStatusContext) {
  setActiveProjectStatusContext(ctxKey);
  if (yearSelect) {
    const defaultYear = selectedProjectSourceYear || activeProjectSourceConfig?.year || "";
    const hasDefaultYear = Array.from(yearSelect.options || []).some((option) => option.value === defaultYear);
    yearSelect.value =
      defaultYear && hasDefaultYear
        ? defaultYear
        : yearSelect.options[0]?.value || "all";
  }
  if (ctxKey === "staff") {
    const level = document.getElementById("projectCompareLevelStaff");
    if (level) level.value = "orgGroup";
    ["projectMonthFromStaff", "projectMonthToStaff", "projectCompareSearchStaff"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    document.querySelectorAll('#projectCompareOrgsStaff input').forEach((el) => { el.checked = false; });
    ["projectScopeStaff", "projectStatusFilterStaff", "projectAdvanceFilterStaff"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "all";
    });
  }
  if (orgTypeSelect) orgTypeSelect.value = "all";
  initOrgOptions();
  if (orgSelect) orgSelect.value = "all";
  if (projectSearchInput) projectSearchInput.value = "";
  if (currentSort) {
    currentSort.key = null;
    currentSort.direction = "asc";
  }
  lastProjectStatusRefreshSignatureByContext[ctxKey] = "";
  lastProjectStatusProjectsRefByContext[ctxKey] = null;
  syncProjectSortIndicators(ctxKey);
  refreshProjectStatus(ctxKey);
}

function exportVisibleProjectsCsv(ctxKey = activeProjectStatusContext) {
  if (!isUserAuthenticated) return;
  const visibleProjects = getVisibleProjectsForContext(ctxKey);
  if (!visibleProjects.length || !window.sgcuCsvExport?.download) return;

  const headers = [
    "รหัสโครงการ",
    "ชื่อโครงการ",
    "ประเภทองค์กร",
    "ฝ่าย/ชมรม",
    "สถานะ",
    "งบประมาณ",
    "แหล่งเงิน",
    "วันสิ้นสุดการปฏิบัติงาน",
    "กำหนดปิดโครงการ"
  ];
  const rows = visibleProjects.map((project) => {
    const displayStatus = getDisplayStatusForList(project);
    return {
      "รหัสโครงการ": project.code || "",
      "ชื่อโครงการ": project.name || "",
      "ประเภทองค์กร": project.orgGroup || "",
      "ฝ่าย/ชมรม": project.orgName || "",
      "สถานะ": displayStatus.text || project.statusMain || project.status || "",
      "งบประมาณ": project.budget || 0,
      "แหล่งเงิน": project.fundSource || "",
      "วันสิ้นสุดการปฏิบัติงาน": project.lastWorkDate || "",
      "กำหนดปิดโครงการ": project.closeDueDate || ""
    };
  });

  window.sgcuCsvExport.download({
    headers,
    rows,
    fileName: ctxKey === "staff" ? "sgcu-treasurer-handover-staff" : "sgcu-project-status"
  });
}

function getProjectDaysToDeadline(project) {
  const days = project?.daysToDeadline;
  return typeof days === "number" && !isNaN(days) ? days : null;
}

function getTodayStart() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function getProjectLastWorkDate(project) {
  if (project?.lastWorkDateObj instanceof Date && !isNaN(project.lastWorkDateObj.getTime())) {
    return project.lastWorkDateObj;
  }
  return parseProjectDate(project?.lastWorkDate || "");
}

function formatProjectCheckRemainingDays(days) {
  if (typeof days !== "number" || !Number.isFinite(days)) return "-";
  if (days < 0) return `เลยกำหนด ${Math.abs(days).toLocaleString("th-TH")} วัน`;
  if (days === 0) return "วันนี้";
  return `เหลือ ${days.toLocaleString("th-TH")} วัน`;
}

function getProjectCheckDateDiffDays(targetDate) {
  if (!(targetDate instanceof Date) || isNaN(targetDate.getTime())) return null;
  const today = getTodayStart();
  const targetStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
  return Math.floor((targetStart.getTime() - today.getTime()) / 86400000);
}

function getAdvanceCheckMeta(project) {
  const advanceStatus = (project.advanceStatus || "").toString().trim();
  if (advanceStatus !== "ยังไม่เริ่มดำเนินการ") return null;

  const lastWorkDate = getProjectLastWorkDate(project);
  if (!lastWorkDate) return null;

  const daysToWorkDate = getProjectCheckDateDiffDays(lastWorkDate);
  if (daysToWorkDate === null) return null;

  const remainingDays = daysToWorkDate - 8;
  return { remainingDays, remainingText: formatProjectCheckRemainingDays(remainingDays) };
}

function getTransferCheckMeta(project) {
  const transferStatus = (project.transferStatus || "").toString().trim();
  const days = getProjectDaysToDeadline(project);
  return days !== null && transferStatus === ""
    ? { remainingDays: days, remainingText: formatProjectCheckRemainingDays(days) }
    : null;
}

function buildProjectOpsRows(filtered, metaGetter) {
  return (filtered || [])
    .map((project) => {
      const meta = metaGetter(project);
      return meta ? { project, ...meta } : null;
    })
    .filter(Boolean)
    .sort((a, b) => {
      const aDays = a.remainingDays;
      const bDays = b.remainingDays;
      if (aDays === null && bDays === null) return 0;
      if (aDays === null) return 1;
      if (bDays === null) return -1;
      return aDays - bDays;
    });
}

function getStaffFinanceOverdueRows() {
  return {
    advance: (lastStaffProjectCheckRows.advance || []).filter((row) => row.remainingDays < 0),
    transfer: (lastStaffProjectCheckRows.transfer || []).filter((row) => row.remainingDays < 0)
  };
}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getStaffFinanceNotificationUrl() {
  return `${window.location.origin}${window.location.pathname}#dashboard-staff`;
}

async function showStaffFinanceOverdueNotification(overdueRows) {
  const advanceCount = overdueRows.advance.length;
  const transferCount = overdueRows.transfer.length;
  if (!advanceCount && !transferCount) return false;

  const total = advanceCount + transferCount;
  const firstProject = overdueRows.advance[0]?.project || overdueRows.transfer[0]?.project || null;
  const firstProjectText = firstProject
    ? ` รายการแรก: ${firstProject.code || "-"} ${firstProject.name || ""}`.trim()
    : "";
  const body = [
    advanceCount ? `ยืมรองจ่าย ${advanceCount.toLocaleString("th-TH")} โครงการ` : "",
    transferCount ? `โอนงบประมาณ ${transferCount.toLocaleString("th-TH")} โครงการ` : ""
  ].filter(Boolean).join(" / ");
  const notificationOptions = {
    data: { url: getStaffFinanceNotificationUrl() }
  };

  if (window.sgcuWebPush?.showNotification) {
    return window.sgcuWebPush.showNotification(
      `มีงานการเงินเลยกำหนด ${total.toLocaleString("th-TH")} โครงการ`,
      `${body}${firstProjectText ? `\n${firstProjectText}` : ""}`,
      notificationOptions
    );
  }

  if (typeof window.Notification === "undefined" || Notification.permission !== "granted") return false;
  // eslint-disable-next-line no-new
  new Notification(`มีงานการเงินเลยกำหนด ${total.toLocaleString("th-TH")} โครงการ`, {
    body: `${body}${firstProjectText ? `\n${firstProjectText}` : ""}`,
    icon: "img/icons/treasurer-icon-192.png",
    badge: "img/icons/treasurer-icon-192.png",
    data: notificationOptions.data
  });
  return true;
}

async function maybeNotifyStaffFinanceOverdue(now = new Date()) {
  if (!isUserAuthenticated) return;
  if (typeof staffViewMode !== "undefined" && staffViewMode !== "staff") return;
  if (
    now.getHours() < STAFF_FINANCE_OVERDUE_NOTIFY_HOUR ||
    (now.getHours() === STAFF_FINANCE_OVERDUE_NOTIFY_HOUR && now.getMinutes() < STAFF_FINANCE_OVERDUE_NOTIFY_MINUTE)
  ) return;

  const todayKey = getLocalDateKey(now);
  try {
    if (window.localStorage?.getItem(STAFF_FINANCE_OVERDUE_NOTIFY_KEY) === todayKey) return;
  } catch (_) {
    // continue without localStorage dedupe
  }

  const overdueRows = getStaffFinanceOverdueRows();
  if (!overdueRows.advance.length && !overdueRows.transfer.length) return;

  const didShow = await showStaffFinanceOverdueNotification(overdueRows);
  if (!didShow) return;

  try {
    window.localStorage?.setItem(STAFF_FINANCE_OVERDUE_NOTIFY_KEY, todayKey);
  } catch (_) {
    // ignore localStorage errors
  }
}

function scheduleStaffFinanceOverdueNotification() {
  if (staffFinanceOverdueNotifyTimer) {
    window.clearTimeout(staffFinanceOverdueNotifyTimer);
    staffFinanceOverdueNotifyTimer = null;
  }

  const now = new Date();
  const nextRun = new Date(now);
  nextRun.setHours(STAFF_FINANCE_OVERDUE_NOTIFY_HOUR, STAFF_FINANCE_OVERDUE_NOTIFY_MINUTE, 0, 0);
  if (nextRun.getTime() <= now.getTime()) {
    nextRun.setDate(nextRun.getDate() + 1);
  }
  const delay = Math.max(1000, nextRun.getTime() - now.getTime());
  staffFinanceOverdueNotifyTimer = window.setTimeout(() => {
    void maybeNotifyStaffFinanceOverdue(new Date());
    scheduleStaffFinanceOverdueNotification();
  }, delay);
}

function syncStaffFinanceOverdueNotification() {
  scheduleStaffFinanceOverdueNotification();
  void maybeNotifyStaffFinanceOverdue(new Date());
}

function renderProjectOpsTable(tbody, rows) {
  if (!tbody) return;
  const total = document.getElementById("projectCheckTotalStaff");
  if (total) total.textContent = `ทั้งหมด ${rows.length.toLocaleString("th-TH")} รายการ`;
  const colSpan = 3;
  if (!tbody.dataset.copyCodeBound) {
    tbody.addEventListener("click", async (event) => {
      const button = event.target.closest("button[data-copy-project-code]");
      if (!button || !tbody.contains(button)) return;
      const feedback = document.getElementById("projectCodeCopyFeedbackStaff");
      try {
        await navigator.clipboard.writeText(button.dataset.copyProjectCode);
        if (feedback) feedback.textContent = `คัดลอกรหัส ${button.dataset.copyProjectCode} แล้ว`;
      } catch (error) {
        if (feedback) feedback.textContent = "คัดลอกไม่สำเร็จ กรุณาลองอีกครั้ง";
      }
    });
    tbody.dataset.copyCodeBound = "true";
  }
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="${colSpan}" class="list-empty-cell">${renderListEmptyState("ยังไม่มีรายการที่ต้องตรวจ", "รายการที่ต้องตรวจจะแสดงที่นี่เมื่อมีข้อมูล")}</td></tr>`;
    return;
  }

  let overdueIndex = 0;
  const html = rows.map(({ project, remainingDays, remainingText }) => `
    <tr class="${remainingDays < 0 ? `is-overdue ${overdueIndex++ % 2 ? "is-overdue-dark" : "is-overdue-light"}` : ""}">
      <td class="project-staff-alert-code-cell"><button type="button" class="project-staff-alert-code" data-copy-project-code="${escapeHtml(project.code || "")}" aria-label="คัดลอกรหัส ${escapeHtml(project.code || "")}" title="กดเพื่อคัดลอกรหัส" ${project.code ? "" : "disabled"}>${escapeHtml(project.code || "—")}</button></td>
      <td class="project-staff-alert-project-cell">
        <div class="project-staff-alert-project">${escapeHtml(project.name || "")}</div>
        <div class="project-staff-alert-org">${escapeHtml(project.orgName || "")}</div>
      </td>
      <td class="project-staff-alert-meta-cell">${escapeHtml(remainingText || "-")}</td>
    </tr>
  `).join("");

  tbody.innerHTML = html;
}

function animateProjectTabRows(tbody) {
  if (!tbody || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const row of tbody.rows) row.classList.add("project-tab-row-enter");
}

function syncStaffProjectCheckTabs() {
  const hint = document.getElementById("projectSheetStatusHintStaff");
  if (hint) hint.textContent = "เมื่อพ้นกำหนดอนุมัติ ให้" + projectSheetStatusInstructions[activeStaffProjectCheckType];
  document.querySelectorAll("[data-project-check-type]").forEach((btn) => {
    const type = btn.dataset.projectCheckType || "advance";
    btn.classList.toggle("is-active", type === activeStaffProjectCheckType);
    btn.setAttribute("aria-selected", type === activeStaffProjectCheckType ? "true" : "false");
    if (btn.dataset.projectCheckBound === "true") return;
    btn.dataset.projectCheckBound = "true";
    btn.addEventListener("click", () => {
      if (activeStaffProjectCheckType === type) return;
      activeStaffProjectCheckType = type;
      syncStaffProjectCheckTabs();
      const tbody = projectStatusContexts.staff?.projectAdvanceBlockedTableBodyEl;
      renderProjectOpsTable(tbody, lastStaffProjectCheckRows[type] || []);
      animateProjectTabRows(tbody);
    });
  });
}

function setActiveStaffProjectWorkflowTab(tab = "checks") {
  const normalized = (tab || "checks").toString().trim() || "checks";
  activeStaffProjectWorkflowTab = normalized;
  document.querySelectorAll("[data-project-workflow-tab]").forEach((btn) => {
    const btnTab = btn.dataset.projectWorkflowTab || "checks";
    const isActive = btnTab === activeStaffProjectWorkflowTab;
    btn.classList.toggle("is-active", isActive);
    btn.setAttribute("aria-selected", isActive ? "true" : "false");
  });
  document.querySelectorAll("[data-project-workflow-toc]").forEach((btn) => {
    const btnTab = btn.dataset.projectWorkflowToc || "";
    const isActive = btnTab === activeStaffProjectWorkflowTab;
    btn.classList.toggle("is-active", isActive);
    btn.setAttribute("aria-current", isActive ? "true" : "false");
  });
  window.syncDashboardMobileActionBar?.();
}

function syncDashboardDesktopFilterState() {
  const button = document.querySelector('[data-project-workflow-toc="filters"]');
  const ctx = projectStatusContexts.staff;
  if (!button || !ctx) return;

  const currentYear = (ctx.yearSelect?.value || "all").toString();
  if (!button.dataset.filterDefaultYear) {
    button.dataset.filterDefaultYear = currentYear;
  }
  const activeCount = [
    currentYear !== button.dataset.filterDefaultYear,
    (ctx.orgTypeSelect?.value || "all") !== "all",
    (ctx.orgSelect?.value || "all") !== "all",
    Boolean(getStaffProjectTrackingFilters().monthFrom || getStaffProjectTrackingFilters().monthTo),
    getStaffProjectTrackingFilters().orgs.length > 0,
    getStaffProjectTrackingFilters().scope !== "all",
    getStaffProjectTrackingFilters().status !== "all",
    getStaffProjectTrackingFilters().advance !== "all",
    Boolean((ctx.projectSearchInput?.value || "").trim())
  ].filter(Boolean).length;

  button.classList.toggle("has-active-filters", activeCount > 0);
  button.dataset.filterCount = activeCount ? String(activeCount) : "";
  button.setAttribute(
    "aria-label",
    activeCount ? `เปิดตัวกรอง (${activeCount} รายการใช้งานอยู่)` : "เปิดตัวกรอง"
  );
}

function syncStaffProjectWorkflowTabs() {
  const filterHost = document.getElementById("filterBarHostDashboardStaff");
  const filterBackdrop = document.getElementById("dashboardFilterBackdropStaff");
  const filterCloseBtn = document.getElementById("dashboardFilterCloseStaff");
  const filterTocBtn = document.querySelector('[data-project-workflow-toc="filters"]');
  const filterNav = filterTocBtn?.closest(".dashboard-sticky-controls") || null;
  let filterCloseTimer = null;
  const finishClosingFloatingFilters = () => {
    filterHost?.classList.remove("is-floating-open", "is-closing");
    filterBackdrop?.classList.remove("is-closing");
    filterBackdrop?.setAttribute("hidden", "");
    document.body.classList.remove("has-dashboard-floating-filter");
    if (filterNav?.parentNode && filterHost && filterBackdrop) {
      filterNav.parentNode.insertBefore(filterBackdrop, filterNav);
      filterNav.parentNode.insertBefore(filterHost, filterNav);
    }
    filterCloseTimer = null;
  };
  const closeFloatingFilters = () => {
    filterTocBtn?.setAttribute("aria-expanded", "false");
    if (!filterHost?.classList.contains("is-floating-open")) {
      finishClosingFloatingFilters();
      return;
    }
    filterHost.classList.add("is-closing");
    filterBackdrop?.classList.add("is-closing");
    if (filterCloseTimer) window.clearTimeout(filterCloseTimer);
    filterCloseTimer = window.setTimeout(finishClosingFloatingFilters, 170);
  };
  const openFloatingFilters = () => {
    if (filterCloseTimer) {
      window.clearTimeout(filterCloseTimer);
      filterCloseTimer = null;
    }
    if (filterBackdrop) document.body.appendChild(filterBackdrop);
    if (filterHost) document.body.appendChild(filterHost);
    filterHost?.classList.remove("is-closing");
    filterBackdrop?.classList.remove("is-closing");
    filterHost?.classList.add("is-floating-open");
    filterBackdrop?.removeAttribute("hidden");
    filterTocBtn?.setAttribute("aria-expanded", "true");
    document.body.classList.add("has-dashboard-floating-filter");
    window.setTimeout(() => {
      document.getElementById("yearSelectStaff")?.focus?.({ preventScroll: true });
    }, 80);
  };

  if (filterCloseBtn && filterCloseBtn.dataset.dashboardFilterBound !== "true") {
    filterCloseBtn.dataset.dashboardFilterBound = "true";
    filterCloseBtn.addEventListener("click", closeFloatingFilters);
  }
  if (filterBackdrop && filterBackdrop.dataset.dashboardFilterBound !== "true") {
    filterBackdrop.dataset.dashboardFilterBound = "true";
    filterBackdrop.addEventListener("click", closeFloatingFilters);
  }
  if (filterHost && filterHost.dataset.dashboardFilterEscapeBound !== "true") {
    filterHost.dataset.dashboardFilterEscapeBound = "true";
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && filterHost.classList.contains("is-floating-open")) {
        closeFloatingFilters();
        filterTocBtn?.focus?.({ preventScroll: true });
      }
    });
  }

  document.querySelectorAll("[data-project-workflow-tab]").forEach((btn) => {
    const tab = btn.dataset.projectWorkflowTab || "checks";
    if (btn.dataset.projectWorkflowBound === "true") return;
    btn.dataset.projectWorkflowBound = "true";
    btn.addEventListener("click", () => {
      setActiveStaffProjectWorkflowTab(tab);
    });
  });

  document.querySelectorAll("[data-project-workflow-toc]").forEach((btn) => {
    const tab = btn.dataset.projectWorkflowToc || "";
    if (!tab) return;
    if (btn.dataset.projectWorkflowTocBound === "true") return;
    btn.dataset.projectWorkflowTocBound = "true";
    btn.addEventListener("click", () => {
      if (tab === "filters") {
        openFloatingFilters();
        return;
      }
      setActiveStaffProjectWorkflowTab(tab);
      const targetId = btn.dataset.projectWorkflowTarget || "";
      const target = targetId ? document.getElementById(targetId) : null;
      if (target) scrollToStaffProjectSection(target);
    });
  });

  setActiveStaffProjectWorkflowTab(activeStaffProjectWorkflowTab);
  syncDashboardDesktopFilterState();
  document.querySelectorAll("[data-project-workflow-panel]").forEach((panel) => {
    const tab = panel.dataset.projectWorkflowPanel || "checks";
    panel.hidden = tab !== activeStaffProjectWorkflowTab;
  });
  initStaffProjectWorkflowScrollSpy();
}

function setStaffProjectWorkflowTab(tab = "checks") {
  const normalized = (tab || "").toString().trim();
  if (!normalized) return;
  setActiveStaffProjectWorkflowTab(normalized);
}

window.sgcuSetStaffProjectWorkflowTab = setStaffProjectWorkflowTab;

function getStaffProjectSectionOffset() {
  const header = document.querySelector(".site-header");
  const headerHeight = header?.getBoundingClientRect().height || 0;
  const controls = document.querySelector('.page-view[data-page="dashboard-staff"] .dashboard-sticky-controls');
  const controlsHeight = controls?.getBoundingClientRect().height || 0;
  if (!controlsHeight) return headerHeight + 12;
  // Use the same measured clearance for navigation and its active-section marker.
  const stickyTop = headerHeight + 8;
  controls.style.top = `${stickyTop}px`;
  return stickyTop + controlsHeight + 12;
}

function scrollToStaffProjectSection(target) {
  sectionNavigation.go(target, getStaffProjectSectionOffset());
}

window.sgcuScrollToStaffProjectSection = scrollToStaffProjectSection;

function initStaffProjectWorkflowScrollSpy() {
  if (staffProjectWorkflowSpyReady) return;
  const navButtons = Array.from(document.querySelectorAll("[data-project-workflow-toc]"))
    .filter((btn) => (btn.dataset.projectWorkflowToc || "") !== "filters");
  const sections = navButtons
    .map((btn) => ({
      tab: btn.dataset.projectWorkflowToc || "",
      el: document.getElementById(btn.dataset.projectWorkflowTarget || "")
    }))
    .filter((item) => item.tab && item.el);
  if (!sections.length) return;

  const updateActiveFromScroll = () => {
    staffProjectWorkflowScrollSpyRaf = 0;
    const activePage = document.querySelector(".page-view.active")?.dataset.page || "";
    if (activePage !== "dashboard-staff" || sectionNavigation.moving) return;

    const checkpoint = getStaffProjectSectionOffset() + 2;
    let current = sections[0];
    sections.forEach((item) => {
      const rect = item.el.getBoundingClientRect();
      if (rect.top <= checkpoint) current = item;
    });

    const last = sections[sections.length - 1];
    if (last?.el && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8) {
      current = last;
    }
    if (current?.tab && current.tab !== activeStaffProjectWorkflowTab) {
      setActiveStaffProjectWorkflowTab(current.tab);
    }
  };

  const scheduleUpdate = () => {
    if (staffProjectWorkflowScrollSpyRaf) return;
    staffProjectWorkflowScrollSpyRaf = window.requestAnimationFrame(updateActiveFromScroll);
  };

  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  window.addEventListener("resize", scheduleUpdate);
  window.addEventListener("sgcu:page-active", scheduleUpdate);
  staffProjectWorkflowSpyReady = true;
  scheduleUpdate();
}

function updateStaffProjectOperationsPanel(filtered) {
  const ctx = projectStatusContexts.staff || {};
  if (!ctx.projectStaffOpsPanelEl) return;

  const data = Array.isArray(filtered) ? filtered : getAllLoadedProjects();
  if (!isUserAuthenticated) {
    ctx.projectStaffOpsPanelEl.hidden = true;
    return;
  }
  ctx.projectStaffOpsPanelEl.hidden = false;

  syncStaffProjectWorkflowTabs();
  const closureExportProjects = filterClosureMailMergeProjects(data, "staff");
  if (ctx.projectClosureMailMergeExportBtn) {
    ctx.projectClosureMailMergeExportBtn.disabled = !isUserAuthenticated || closureExportProjects.length === 0 || !window.sgcuCsvExport?.download;
  }
  if (ctx.projectClosureExportMonthCaptionEl) {
    ctx.projectClosureExportMonthCaptionEl.textContent = formatClosureExportMonthCaption(data, "staff");
  }

  const sheetUrl = (activeProjectSourceConfig?.projectUrl || "").toString().trim();
  if (ctx.projectStaffSourceSheetLinkEl) {
    if (sheetUrl) {
      ctx.projectStaffSourceSheetLinkEl.href = sheetUrl;
      ctx.projectStaffSourceSheetLinkEl.hidden = false;
    } else {
      ctx.projectStaffSourceSheetLinkEl.hidden = true;
    }
  }

  const advanceRows = buildProjectOpsRows(data, getAdvanceCheckMeta);
  const transferRows = buildProjectOpsRows(data, getTransferCheckMeta);
  lastStaffProjectCheckRows.advance = advanceRows;
  lastStaffProjectCheckRows.transfer = transferRows;
  const overdue = getStaffFinanceOverdueRows();
  for (const [badge, rows] of [
    [ctx.projectAdvanceBlockedCountEl, overdue.advance],
    [ctx.projectTransferBlockedCountEl, overdue.transfer]
  ]) {
    if (!badge) continue;
    badge.textContent = rows.length.toLocaleString("th-TH");
    badge.hidden = rows.length === 0;
  }
  syncStaffFinanceOverdueNotification();
  syncStaffProjectCheckTabs();
  renderProjectOpsTable(ctx.projectAdvanceBlockedTableBodyEl, lastStaffProjectCheckRows[activeStaffProjectCheckType] || []);
}

function getProjectBudget100(project) {
  const value = project?.approvedBudget100 ?? project?.budget ?? 0;
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function shouldIncludeClosureMailMergeProject(project) {
  const statusClose = (project?.statusClose || "").toString().trim();
  return (
    statusClose !== "" &&
    statusClose !== "ส่งกิจการนิสิตเรียบร้อย" &&
    statusClose !== "ยกเลิกโครงการ" &&
    getProjectBudget100(project) !== 0
  );
}

function parseClosureExportUntilMonth(ctxKey = "staff") {
  const value = (projectStatusContexts[ctxKey]?.projectClosureExportUntilMonthInput?.value || "").toString().trim();
  const match = value.match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex) || monthIndex < 0 || monthIndex > 11) return null;
  return {
    value,
    endDate: new Date(year, monthIndex + 1, 0, 23, 59, 59, 999)
  };
}

function getProjectClosureDueDate(project) {
  if (project?.closeDueDateObj instanceof Date && !isNaN(project.closeDueDateObj.getTime())) {
    return project.closeDueDateObj;
  }
  const parsed = parseProjectDate(project?.closeDueDate || "");
  if (parsed && project) project.closeDueDateObj = parsed;
  return parsed;
}

function filterClosureMailMergeProjects(sourceProjects, ctxKey = "staff") {
  const monthFilter = parseClosureExportUntilMonth(ctxKey);
  return (sourceProjects || [])
    .filter(shouldIncludeClosureMailMergeProject)
    .filter((project) => {
      if (!monthFilter) return true;
      const dueDate = getProjectClosureDueDate(project);
      return !!dueDate && dueDate.getTime() <= monthFilter.endDate.getTime();
    });
}

function formatClosureExportMonthCaption(projects, ctxKey = "staff") {
  const monthFilter = parseClosureExportUntilMonth(ctxKey);
  const count = filterClosureMailMergeProjects(projects, ctxKey).length.toLocaleString("th-TH");
  if (!monthFilter) return `พร้อมส่งออก ${count} รายการจากทุกเดือน โดยอ้างอิงกำหนดปิดโครงการ`;
  const [year, month] = monthFilter.value.split("-");
  const monthText = new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("th-TH", {
    month: "long",
    year: "numeric"
  });
  return `พร้อมส่งออก ${count} รายการที่มีกำหนดปิดโครงการถึง ${monthText}`;
}

function resolveClosureMailMergeOrgName(project) {
  const group = (project?.orgGroup || "").toString().trim();
  if (group === "องค์การบริหารสโมสรนิสิต") return "องค์การบริหารสโมสรนิสิต จุฬาฯ";
  if (group === "สภานิสิต") return "สภานิสิต";
  return (project?.orgName || "").toString().trim();
}

function resolveClosureDecreePrefix(project) {
  const group = (project?.orgGroup || "").toString().trim();
  const map = {
    "ชมรมฝ่ายศิลปะและวัฒนธรรม": "ART",
    "ชมรมฝ่ายวิชาการ": "VCK",
    "ชมรมฝ่ายพัฒนาสังคมและบำเพ็ญประโยชน์": "PHT",
    "ชมรมฝ่ายกีฬา": "SPT",
    "องค์การบริหารสโมสรนิสิต": "SGCU",
    "สภานิสิต": "SCCU"
  };
  return map[group] || "";
}

function resolveClosureAcademicYearShort(project) {
  const year = (project?.year || selectedProjectSourceYear || "").toString().trim();
  return year ? year.slice(-2) : "";
}

function buildClosureDecreeText(project) {
  const prefix = resolveClosureDecreePrefix(project);
  const year = resolveClosureAcademicYearShort(project);
  const base = [prefix, year].filter(Boolean).join("");
  return base ? `${base}/........` : "";
}

function formatCsvTextCell(value) {
  const text = (value || "").toString().trim();
  if (!text) return "";
  return `="${text.replaceAll("\"", "\"\"")}"`;
}

function getOrgFilterEntryForProject(project) {
  const orgName = (project?.orgName || "").toString().trim();
  const orgGroup = (project?.orgGroup || "").toString().trim();
  const rows = typeof getProjectOrgFiltersForYear === "function"
    ? getProjectOrgFiltersForYear(project?.year)
    : (orgFilters || []);
  return rows.find((entry) =>
    (entry.name || "").toString().trim() === orgName &&
    (!orgGroup || (entry.group || "").toString().trim() === orgGroup)
  ) || rows.find((entry) => (entry.name || "").toString().trim() === orgName) || null;
}

function resolveClosureAccountName(project) {
  return resolveClosureMailMergeOrgName(project);
}

function resolveClosureAccountNo(project) {
  const entry = getOrgFilterEntryForProject(project);
  return entry?.accountNo || "";
}

function exportClosureMailMergeCsv(ctxKey = "staff") {
  if (!isUserAuthenticated) return;
  const sourceProjects = ctxKey === "staff" ? getAllLoadedProjects() : getVisibleProjectsForContext(ctxKey);
  if (!sourceProjects.length || !window.sgcuCsvExport?.download) return;

  const headers = [
    "รหัสโครงการ",
    "ตามที่",
    "ฎีกา",
    "โครงการ",
    "ครั้งที่",
    "จำนวน",
    "บัญชี",
    "เลขที่"
  ];

  const monthFilter = parseClosureExportUntilMonth(ctxKey);
  const rows = filterClosureMailMergeProjects(sourceProjects, ctxKey)
    .map((project) => ({
      "รหัสโครงการ": project.code || "",
      "ตามที่": resolveClosureMailMergeOrgName(project),
      "ฎีกา": buildClosureDecreeText(project),
      "โครงการ": project.name || "",
      "ครั้งที่": formatCsvTextCell(project.councilMeetingNo),
      "จำนวน": getProjectBudget100(project),
      "บัญชี": resolveClosureAccountName(project),
      "เลขที่": resolveClosureAccountNo(project)
    }));

  window.sgcuCsvExport.download({
    headers,
    rows,
    fileName: monthFilter?.value
      ? `sgcu-project-closure-mail-merge-until-${monthFilter.value}`
      : "sgcu-project-closure-mail-merge"
  });
}


function setLoading(isLoading, ctxKey = activeProjectStatusContext) {
  const ctx = projectStatusContexts[ctxKey] || {};
  const budgetCanvas = ctx.budgetChartCanvas;
  const statusCanvas = ctx.statusPieCanvas;

  const budgetSkel = ctx.budgetChartSkeletonEl;
  const statusSkel = ctx.statusPieSkeletonEl;
  const tableSkel = ctx.projectTableSkeletonEl;
  const dashboardSkel = ctx.dashboardOverviewSkeletonEl;
  const dashboardContent = ctx.dashboardOverviewContentEl;
  const dashboardReadiness = ctx.projectStaffOpsPanelEl;
  const dashboardDocumentSettings = ctx.dashboardDocumentSettingsEl;

  if (budgetSkel) budgetSkel.style.display = isLoading ? "block" : "none";
  if (statusSkel) statusSkel.style.display = isLoading ? "flex" : "none";
  if (tableSkel) tableSkel.style.display = isLoading ? "block" : "none";
  if (dashboardSkel) dashboardSkel.style.display = isLoading ? "grid" : "none";

  if (budgetCanvas) budgetCanvas.style.visibility = isLoading ? "hidden" : "visible";
  if (statusCanvas) statusCanvas.style.visibility = isLoading ? "hidden" : "visible";
  if (ctx.tableBodyEl) ctx.tableBodyEl.style.visibility = isLoading ? "hidden" : "visible";
  ctx.calendarViewEl?.setAttribute("aria-busy", String(isLoading));
  if (dashboardReadiness) dashboardReadiness.style.visibility = isLoading ? "hidden" : "visible";
  if (dashboardDocumentSettings) dashboardDocumentSettings.style.visibility = isLoading ? "hidden" : "visible";
  if (dashboardContent) dashboardContent.style.visibility = isLoading ? "hidden" : "visible";

  budgetCanvas?.parentElement?.classList.toggle("is-loading", isLoading);
  statusCanvas?.parentElement?.classList.toggle("is-loading", isLoading);
  ctx.projectTableAreaEl?.classList.toggle("is-loading", isLoading);
  dashboardReadiness?.classList.toggle("is-loading", isLoading);
  dashboardDocumentSettings?.classList.toggle("is-loading", isLoading);
  dashboardContent?.classList.toggle("is-loading", isLoading);

  budgetCanvas?.parentElement?.setAttribute("aria-busy", isLoading ? "true" : "false");
  statusCanvas?.parentElement?.setAttribute("aria-busy", isLoading ? "true" : "false");
  ctx.projectTableAreaEl?.setAttribute("aria-busy", isLoading ? "true" : "false");
  dashboardReadiness?.setAttribute("aria-busy", isLoading ? "true" : "false");
  dashboardDocumentSettings?.setAttribute("aria-busy", isLoading ? "true" : "false");
  dashboardContent?.setAttribute("aria-busy", isLoading ? "true" : "false");

  if (isLoading) {
    if (ctx.projectTableAreaEl) ctx.projectTableAreaEl.style.display = "block";
  } else {
    toggleProjectStatusAccess(isUserAuthenticated, ctxKey);
  }
}

function setProjectDataLoadState(type = "", message = "", options = {}) {
  Object.values(projectStatusContexts || {}).forEach((ctx) => {
    const stateEl = ctx?.projectDataLoadStateEl;
    if (!stateEl) return;
    const safeType = (type || "").toString().trim();
    const text = (message || "").toString().trim();
    if (!safeType || !text) {
      stateEl.hidden = true;
      stateEl.replaceChildren();
      return;
    }

    stateEl.hidden = false;
    renderLoadState(stateEl, safeType, text, {
      className: `load-state load-state-${safeType}`,
      captionClassName: "load-state-caption",
      retryButtonId: options.retryButtonId || `projectDataRetryButton${ctx.suffix || ""}`,
      onRetry: typeof options.onRetry === "function" ? options.onRetry : null,
      retryLabel: options.retryLabel || "ลองโหลดข้อมูลใหม่"
    });
  });
}

function toggleProjectStatusAccess(isAuthenticated, ctxKey = activeProjectStatusContext) {
  const ctx = projectStatusContexts[ctxKey] || {};
  if (ctx.projectTableAreaEl) {
    ctx.projectTableAreaEl.style.display = isAuthenticated ? "block" : "none";
  }
  if (ctx.projectExportCsvBtn) {
    ctx.projectExportCsvBtn.disabled = !isAuthenticated;
  }
  if (ctx.projectStaffOpsPanelEl) {
    if (!isAuthenticated) {
      ctx.projectStaffOpsPanelEl.hidden = true;
    } else {
      ctx.projectStaffOpsPanelEl.hidden = false;
      syncStaffProjectWorkflowTabs();
    }
  }
  if (ctx.projectClosureMailMergeExportBtn) {
    const availableProjects = isAuthenticated && ctxKey === "staff"
      ? getAllLoadedProjects()
      : isAuthenticated
        ? getVisibleProjectsForContext(ctxKey)
        : [];
    ctx.projectClosureMailMergeExportBtn.disabled = !isAuthenticated || availableProjects.length === 0;
  }
}

function updateNavVisibility(isAuthenticated) {
  if (!navLinksAll.length) return;
  const mobileMenuButton = document.getElementById("hamburgerBtn");
  if (mobileMenuButton) mobileMenuButton.style.display = isAuthenticated ? "" : "none";
  const allowedPages = getAllowedPagesForCurrentState();
  const publicAllowed = new Set(["home", "about", "news", "login"]);
  navLinksAll.forEach((link) => {
    const mode = link.dataset.visible || "public";
    const page = link.dataset.page || "";
    if (!allowedPages.has(page)) {
      link.style.display = "none";
      return;
    }
    if (!isAuthenticated && (mode === "authenticated" || !publicAllowed.has(page))) {
      link.style.display = "none";
    } else if (mode === "public-only") {
      link.style.display = isAuthenticated ? "none" : "";
    } else {
      link.style.display = "";
    }
  });
  syncDesktopNavGroupVisibility();
  syncMobileNavGroupVisibility();
  syncMobileBottomNavVisibility();
  if (typeof window.syncManagementPanels === "function") {
    window.syncManagementPanels();
  }
  if (typeof window.syncManagementLinks === "function") {
    window.syncManagementLinks(document);
  }
}

function syncDesktopNavGroupVisibility() {
  document.querySelectorAll(".staff-manage-card").forEach(card => {
    const allowed = getAllowedPagesForCurrentState();
    card.hidden = !allowed.has("staff-manage");
    card.querySelectorAll("a[data-page]").forEach(link => {
      const enabled = allowed.has(link.dataset.page);
      link.style.display = "";
      link.setAttribute("aria-disabled", String(!enabled));
      link.setAttribute("role", "link");
      if (enabled) {
        link.href = `#${link.dataset.page}`;
        link.removeAttribute("tabindex");
      } else {
        link.removeAttribute("href");
        link.setAttribute("tabindex", "-1");
      }
      let status = link.querySelector(".staff-manage-access");
      if (!status) {
        status = document.createElement("small");
        status.className = "staff-manage-access";
        status.textContent = "ไม่มีสิทธิ์เข้าถึง";
        link.querySelector(".staff-manage-copy").append(status);
      }
      status.hidden = enabled;
    });
    card.querySelectorAll(".staff-manage-group").forEach(group => { group.hidden = false; });
  });
  const navGroups = Array.from(document.querySelectorAll(".desktop-nav .nav-group"));
  navGroups.forEach((group) => {
    const toggleBtn = group.querySelector(".nav-group-toggle");
    const menu = group.querySelector(".nav-group-menu");
    if (!toggleBtn || !menu) return;
    const links = Array.from(menu.querySelectorAll("a[data-page]"));
    const visibleLinks = links.filter((link) => link.style.display !== "none");
    const hasVisibleLinks = visibleLinks.length > 0;
    const isSingle = visibleLinks.length === 1;
    const wasSingle = group.classList.contains("is-single");
    group.classList.toggle("is-single", isSingle);
    if (isSingle || wasSingle) {
      group.classList.remove("is-open");
      toggleBtn.setAttribute("aria-expanded", "false");
      menu.classList.remove("show");
      menu.setAttribute("aria-hidden", String(!isSingle));
    }

    group.style.display = hasVisibleLinks ? "" : "none";
    if (hasVisibleLinks) return;

    // Ensure hidden groups are also closed/reset.
    group.classList.remove("is-open");
    toggleBtn.setAttribute("aria-expanded", "false");
    menu.classList.remove("show");
    menu.setAttribute("aria-hidden", "true");
  });
}

function syncMobileNavGroupVisibility() {
  const mobileGroups = Array.from(document.querySelectorAll(".mobile-menu .mobile-menu-group"));
  const isStaffMode = !!staffAuthUser && staffViewMode === "staff";
  mobileGroups.forEach((group) => {
    const navRole = group.dataset.mobileNav || "common";
    const roleHidden =
      (navRole === "general" && isStaffMode) ||
      (navRole === "staff" && !isStaffMode);
    if (roleHidden) {
      group.style.display = "none";
      group.removeAttribute("open");
      return;
    }

    const links = Array.from(group.querySelectorAll("a[data-page]"));
    const visibleLinks = links.filter((link) => link.style.display !== "none");
    const hasVisibleLinks = visibleLinks.length > 0;
    const hasSingleVisibleLink = visibleLinks.length === 1;

    group.classList.toggle("is-single", hasSingleVisibleLink);
    if (hasSingleVisibleLink && group.tagName === "DETAILS") {
      group.setAttribute("open", "");
    }
    group.style.display = hasVisibleLinks ? "" : "none";
    if (!hasVisibleLinks) {
      group.classList.remove("is-single");
      group.removeAttribute("open");
    }
  });
}

function syncMobileBottomNavVisibility() {
  const bottomRoles = Array.from(document.querySelectorAll(".mobile-bottom-role"));
  const isStaffMode = !!staffAuthUser && staffViewMode === "staff";
  bottomRoles.forEach((role) => {
    const navRole = role.dataset.mobileBottomNav || "common";
    const roleHidden =
      (navRole === "general" && isStaffMode) ||
      (navRole === "staff" && !isStaffMode);
    role.style.display = roleHidden ? "none" : "";
  });
  window.dispatchEvent(new CustomEvent("sgcu:mobile-bottom-nav-visibility"));
}

function syncRoleNavContainers() {
  const isStaffMode = !!staffAuthUser && staffViewMode === "staff";
  const desktopGeneral = document.getElementById("desktopNavGeneral");
  const desktopStaff = document.getElementById("desktopNavStaff");

  if (desktopGeneral) desktopGeneral.style.display = isStaffMode ? "none" : "flex";
  if (desktopStaff) desktopStaff.style.display = isStaffMode ? "flex" : "none";
  syncMobileBottomNavVisibility();
}

function normalizeStaffRoleCode(role) {
  const raw = (role || "").toString().trim();
  if (!raw) return "";
  const normalized = raw.replace(/^0+(?=\d)/, "");
  return normalized || "0";
}

function hasStaffRoleToken(roleValue, roleToken) {
  const target = normalizeStaffRoleCode(roleToken);
  const tokens = (roleValue || "")
    .toString()
    .split(",")
    .map((item) => normalizeStaffRoleCode(item))
    .filter(Boolean);
  return tokens.includes(target);
}

const STAFF_PAGE_OPTIONS = [
  "dashboard-staff",
  "project-live-staff",
  "treasurer-handover-staff",
  "system-data-staff",
  "activity-log-staff",
  "visitor-stats-staff",
  "borrow-assets-staff",
  "meeting-room-staff",
  "budget-approval-staff",
  "content-news-staff",
  "content-documents-staff",
  "staff-approval",
  "staff-directory-staff",
  "staff-temporary-access-staff",
  "org-representative-approval-staff",
  "login"
];
const STAFF_FULL_ACCESS_PAGES = new Set(STAFF_PAGE_OPTIONS);
let unsubscribeCurrentStaffApproval = null;
let unsubscribeStaffPositionAccess = null;
let unsubscribeCurrentRepresentativeApproval = null;
let staffPositionAccessByName = {};
let staffPositionAccessByCode = {};
const currentStaffApprovalState = {
  email: "",
  hasApproved: false,
  approvedDivisionCodesYY: []
};
const currentRepresentativeApprovalState = {
  email: "",
  hasApproved: false,
  approvedAt: 0,
  loaded: false
};

function normalizeDivisionCodeYY(value) {
  const raw = (value || "").toString().trim();
  if (!raw) return "";
  return raw.padStart(2, "0").slice(-2);
}

function resolveStaffDivisionCodeYY(profile) {
  const directYY = normalizeDivisionCodeYY(profile?.divisionCodeYY || profile?.positionCodeYY || "");
  if (directYY) return directYY;
  const positionCode = (profile?.positionCode || "").toString().trim();
  const match = positionCode.match(/^SGCU\d{2}\.10\.(\d{2})\.\d{2}-\d{3}$/i);
  if (match?.[1]) return normalizeDivisionCodeYY(match[1]);
  const positionText = (profile?.position || "").toString().trim().replace(/\s+/g, " ");
  if (positionText) {
    if (positionText === "เหรัญญิก" || positionText === "เลขานุการฝ่ายเหรัญญิก") return "00";
    if (positionText === "ผู้ช่วยเหรัญญิก") return "01";
    if (positionText.includes("บริหารและพัฒนางบประมาณ")) return "02";
    if (positionText.includes("หาทุนและสิทธิประโยชน์")) return "03";
    if (positionText.includes("กายภาพและพัสดุ")) return "04";
    if (positionText.includes("สำนักบริหารกิจการนิสิต")) return "09";
  }
  return "";
}

function retentionPositionIsActive(entry) {
  const expiry = typeof entry?.retentionExpiresAt?.toMillis === 'function' ? entry.retentionExpiresAt.toMillis() : typeof entry?.retentionExpiresAt?.seconds === 'number' ? entry.retentionExpiresAt.seconds * 1000 : Date.parse(entry?.retentionExpiresAt || '');
  return !entry?.retentionSuspended && entry?.active !== false && !entry?.revoked && !entry?.revokedAt && (!Number.isFinite(expiry) || expiry > Date.now());
}
function resolveStaffDivisionCodesYY(profile) {
  const codes = new Set();
  const positions = Array.isArray(profile?.positions) ? profile.positions : [];
  positions.forEach((entry) => {
    if (!retentionPositionIsActive(entry)) return;
    const byField = normalizeDivisionCodeYY(entry?.yy || entry?.positionCodeYY || entry?.divisionCodeYY || "");
    if (byField) {
      codes.add(byField);
      return;
    }
    const byCode = normalizeDivisionCodeYY(
      (entry?.code || entry?.positionCode || "").toString().match(/^SGCU\d{2}\.10\.(\d{2})\.\d{2}-\d{3}$/i)?.[1] || ""
    );
    if (byCode) codes.add(byCode);
  });
  const legacy = resolveStaffDivisionCodeYY(profile);
  if (legacy) codes.add(legacy);
  return Array.from(codes);
}

function resolveDivisionCodeYYFromPositionLabel(positionText) {
  const text = (positionText || "").toString().trim().replace(/\s+/g, " ");
  if (!text) return "";
  if (text === "เหรัญญิก" || text === "เลขานุการฝ่ายเหรัญญิก") return "00";
  if (text === "ผู้ช่วยเหรัญญิก") return "01";
  if (text.includes("บริหารและพัฒนางบประมาณ")) return "02";
  if (text.includes("หาทุนและสิทธิประโยชน์")) return "03";
  if (text.includes("กายภาพและพัสดุ")) return "04";
  if (text.includes("สำนักบริหารกิจการนิสิต")) return "09";
  return "";
}

function extractApprovedDivisionCodesFromDocs(docs = []) {
  const approvedYY = new Set();
  let hasApproved = false;
  docs.forEach((docSnap) => {
    const data = typeof docSnap?.data === "function" ? (docSnap.data() || {}) : (docSnap || {});
    const status = (data.status || "").toString().trim().toLowerCase();
    if (status !== "approved") return;
    hasApproved = true;
    const codeMatch = (data.approvedPositionCode || "").toString().match(/^SGCU\d{2}\.10\.(\d{2})\.\d{2}-\d{3}$/i);
    const yyFromCode = normalizeDivisionCodeYY(codeMatch?.[1] || "");
    const yyFromLabel = resolveDivisionCodeYYFromPositionLabel(data.approvedPosition || data.requestedPosition || "");
    if (yyFromCode) approvedYY.add(yyFromCode);
    else if (yyFromLabel) approvedYY.add(yyFromLabel);
  });
  return {
    hasApproved,
    divisionCodesYY: Array.from(approvedYY)
  };
}

function getCurrentAcademicYearBE() {
  const now = new Date();
  const yearCE = now.getFullYear();
  const month = now.getMonth() + 1;
  return (month >= 6 ? yearCE : yearCE - 1) + 543;
}

function getAcademicYearFromTimestamp(value) {
  if (!value) return "";
  const date = typeof value?.toDate === "function" ? value.toDate() : new Date(value);
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  const yearCE = date.getFullYear();
  const month = date.getMonth() + 1;
  return String((month >= 6 ? yearCE : yearCE - 1) + 543);
}

function getRepresentativeAcademicYear(item = {}) {
  const explicit = (item.academicYear || item.representativeAcademicYear || item.schoolYear || "").toString().trim();
  if (/^\d{4}$/.test(explicit)) return explicit;
  return getAcademicYearFromTimestamp(item.createdAt || item.reviewedAt || item.updatedAt) || String(getCurrentAcademicYearBE());
}

function isCurrentRepresentativeAcademicYear(item = {}) {
  return getRepresentativeAcademicYear(item) === String(getCurrentAcademicYearBE());
}

function isHeadStaffProfile(profile) {
  if (profile?.retentionNoActivePositions && !window.sgcuSystemAdminAccess?.isAdmin(profile?.email)) return false;
  if (window.sgcuSystemAdminAccess?.isAdmin(profile?.email)) return true;
  const positionText = (profile?.position || "").toString().trim().replace(/\s+/g, " ");
  if (positionText === "เหรัญญิก" || positionText === "เลขานุการฝ่ายเหรัญญิก") return true;
  if (hasStaffRoleToken(profile?.role, "0")) return true;
  const yyList = resolveStaffDivisionCodesYY(profile);
  return yyList.includes("00");
}

function flattenAllowedStaffPageValues(pages) {
  if (Array.isArray(pages)) return pages.flatMap((item) => flattenAllowedStaffPageValues(item));
  if (typeof pages === "string") {
    const text = pages.trim();
    if (!text) return [];
    if (text === "*" || text.toLowerCase() === "all") return STAFF_PAGE_OPTIONS;
    return text.split(/[,;|\n]+/).map((item) => item.trim()).filter(Boolean);
  }
  if (pages && typeof pages === "object") {
    const picked = ["id", "page", "pageId", "value", "name", "label", "route"]
      .map((key) => pages[key])
      .filter((item) => item !== undefined && item !== null && item !== "");
    const truthyKeys = Object.entries(pages)
      .filter(([, enabled]) => enabled === true || enabled === "true" || enabled === 1 || enabled === "1")
      .map(([key]) => key);
    return [...picked, ...truthyKeys].flatMap((item) => flattenAllowedStaffPageValues(item));
  }
  return [];
}

function normalizeAllowedStaffPages(pages, fallbackYY = "") {
  const list = flattenAllowedStaffPageValues(pages)
    .map((item) => {
        const page = (item || "").toString().trim();
        return page === "project-status-staff" ? "treasurer-handover-staff" : page;
      })
    .filter(Boolean);
  const filtered = Array.from(new Set(list.filter((page) => STAFF_PAGE_OPTIONS.includes(page))));
  return filtered.length ? filtered : Array.from(getFallbackAllowedStaffPagesByYY(fallbackYY));
}

function getDefaultAllowedStaffPagesByYY(yy, roleValue = "") {
  const normalizedYY = normalizeDivisionCodeYY(yy);
  if (normalizedYY === "00") {
    return new Set(["treasurer-handover-staff", "dashboard-staff", "system-data-staff", "activity-log-staff", "visitor-stats-staff", "borrow-assets-staff", "meeting-room-staff", "budget-approval-staff", "content-news-staff", "content-documents-staff", "staff-approval", "staff-directory-staff", "staff-temporary-access-staff", "org-representative-approval-staff", "login"]);
  }
  return new Set(["login"]);
}

function getFallbackAllowedStaffPagesByYY(yy) {
  return new Set(["login"]);
}

function getAllowedStaffPagesByYYList(yyList = [], roleValue = "") {
  const list = Array.isArray(yyList) ? yyList : [];
  if (!list.length) return new Set(["login"]);
  const merged = new Set();
  list.forEach((yy) => {
    getDefaultAllowedStaffPagesByYY(yy, roleValue).forEach((page) => merged.add(page));
  });
  return merged;
}

function findAllowedPagesFromPositionCatalog(positionName, yy, zz) {
  const normalizedName = (positionName || "").toString().trim().toLowerCase();
  const normalizedYY = normalizeDivisionCodeYY(yy);
  const normalizedZZ = normalizeDivisionCodeYY(zz);
  if (normalizedName && Array.isArray(staffPositionAccessByName[normalizedName])) {
    return staffPositionAccessByName[normalizedName];
  }
  const codeKey = normalizedYY && normalizedZZ ? `${normalizedYY}.${normalizedZZ}` : "";
  if (codeKey && Array.isArray(staffPositionAccessByCode[codeKey])) {
    return staffPositionAccessByCode[codeKey];
  }
  return null;
}

function getAllowedStaffPagesByProfile(profile) {
  if (profile?.retentionNoActivePositions && !window.sgcuSystemAdminAccess?.isAdmin(profile?.email)) return new Set(["login"]);
  if (isHeadStaffProfile(profile)) return new Set(STAFF_FULL_ACCESS_PAGES);

  // Account controls, including the mode switch, are shared by all staff roles.
  const merged = new Set(["login"]);
  normalizeAllowedStaffPages(profile?.allowedPages, profile?.divisionCodeYY || profile?.positionCodeYY || "")
    .forEach((page) => merged.add(page));
  const positions = Array.isArray(profile?.positions) ? profile.positions : [];
  positions.forEach((entry) => {
    const expiry = typeof entry?.retentionExpiresAt?.toMillis === 'function' ? entry.retentionExpiresAt.toMillis() : typeof entry?.retentionExpiresAt?.seconds === 'number' ? entry.retentionExpiresAt.seconds * 1000 : Date.parse(entry?.retentionExpiresAt || '');
    if (entry.retentionSuspended || entry.active === false || entry.revoked || entry.revokedAt || (Number.isFinite(expiry) && expiry <= Date.now())) return;
    const yy = normalizeDivisionCodeYY(entry?.yy || entry?.positionCodeYY || entry?.divisionCodeYY || "");
    const zz = normalizeDivisionCodeYY(entry?.zz || entry?.positionCodeZZ || entry?.levelCodeZZ || "");
    const catalogPages = findAllowedPagesFromPositionCatalog(entry?.name || entry?.position || "", yy, zz);
    const effectivePages = Array.isArray(catalogPages)
      ? normalizeAllowedStaffPages(catalogPages, yy)
      : normalizeAllowedStaffPages(entry?.allowedPages, yy);
    effectivePages.forEach((page) => merged.add(page));
  });

  if (merged.size) return merged;
  return getAllowedStaffPagesByYYList(
    profile?.divisionCodesYY?.length ? profile.divisionCodesYY : [profile?.divisionCodeYY],
    profile?.role
  );
}

function hasNavigableStaffPages(profile) {
  if (!profile) return false;
  const pages = getAllowedStaffPagesByProfile(profile);
  return Array.from(pages).some((page) => page !== "login");
}

function getAllowedPagesForCurrentState(mode = staffViewMode) {
  const withProjectLive = pages => {
    if (isUserAuthenticated) pages.add("account-work");
    const email = (window.sgcuAuth?.auth?.currentUser?.email || "").toLowerCase();
    if (isUserAuthenticated && (pages.has("project-live-staff") || (globalThis.SGCU_APP_CONFIG?.projectLive?.enabled && ((email === "6534324223@student.chula.ac.th" || window.sgcuSystemAdminAccess?.isAdmin(email)) || (globalThis.SGCU_APP_CONFIG?.projectLive?.recordV2===true && pages.has("dashboard-staff")))) || pages.has("system-data-staff"))) pages.add("project-live-staff");
    else pages.delete("project-live-staff");
    // System administration cannot be granted through annual position allowlists.
    for (const page of ["system-admin-staff", "retention-admin-staff", "system-data-staff", "activity-log-staff"]) {
      if (isUserAuthenticated && mode === "staff" && window.sgcuSystemAdminAccess?.isAdmin(email)) pages.add(page);
      else pages.delete(page);
    }
    if (isUserAuthenticated && mode === "staff" && (window.sgcuSystemAdminAccess?.isAdmin(email) || isHeadStaffProfile(staffAuthUser))) pages.add("visitor-stats-staff");
    else pages.delete("visitor-stats-staff");
    // Content navigation follows the editor grants; a legacy hub grant grants no editor access.
    if (isUserAuthenticated && mode === "staff" && ["content-news-staff", "content-documents-staff"].some(page => pages.has(page))) pages.add("content-management-staff");
    else pages.delete("content-management-staff");
    // The hub grants no feature access; it only groups already permitted pages.
    const managementPages = ["staff-approval", "org-representative-approval-staff", "system-admin-staff", "retention-admin-staff", "staff-temporary-access-staff", "staff-directory-staff", "content-news-staff", "content-documents-staff", "visitor-stats-staff", "activity-log-staff", "system-data-staff"];
    if (isUserAuthenticated && mode === "staff" && managementPages.some(page => pages.has(page))) pages.add("staff-manage");
    else pages.delete("staff-manage");
    return pages;
  };
  const publicAllowed = new Set(["home", "about", "news", "login"]);
  const isAffairsProfile = currentUserProfileType === "affairs";
  if (!isUserAuthenticated) {
    return publicAllowed;
  }

  const allowed = new Set(publicAllowed);
  const protectedAllowed = [
    "project-status",
    "financial-docs",
    "borrow-assets",
    "meeting-room-booking",
    "staff-application"
  ];
  protectedAllowed.forEach((page) => allowed.add(page));
  if (currentRepresentativeApprovalState.hasApproved) {
    allowed.add("budget-approval-request");
  }
  if (isAffairsProfile) {
    allowed.delete("borrow-assets");
    allowed.delete("borrow-assets-staff");
    allowed.delete("budget-approval-request");
  }

  if (staffAuthUser && mode === "staff") {
    const yyAllowed = getAllowedStaffPagesByProfile(staffAuthUser);
    if (isHeadStaffProfile(staffAuthUser)) {
      yyAllowed.add("staff-approval");
      yyAllowed.add("staff-directory-staff");
      yyAllowed.add("staff-temporary-access-staff");
      yyAllowed.add("org-representative-approval-staff");
      yyAllowed.add("content-news-staff");
      yyAllowed.add("content-documents-staff");
      yyAllowed.add("dashboard-staff");
      yyAllowed.add("system-data-staff");
    }
    if (!isHeadStaffProfile(staffAuthUser)) {
      yyAllowed.delete("staff-approval");
      yyAllowed.delete("staff-directory-staff");
      yyAllowed.delete("staff-temporary-access-staff");
      yyAllowed.delete("org-representative-approval-staff");
    }
    if (isAffairsProfile) {
      yyAllowed.delete("borrow-assets");
      yyAllowed.delete("borrow-assets-staff");
    }
    return withProjectLive(yyAllowed);
  }

  if (mode !== "staff") {
    allowed.delete("dashboard-staff");
    allowed.delete("system-data-staff");
    allowed.delete("borrow-assets-staff");
    allowed.delete("treasurer-handover-staff");
    allowed.delete("meeting-room-staff");
    if (!isHeadStaffProfile(staffAuthUser)) {
      allowed.delete("staff-approval");
      allowed.delete("staff-directory-staff");
      allowed.delete("staff-temporary-access-staff");
      allowed.delete("org-representative-approval-staff");
    }
  }

  if (isHeadStaffProfile(staffAuthUser)) {
    allowed.add("budget-approval-request");
    STAFF_FULL_ACCESS_PAGES.forEach((page) => allowed.add(page));
  }

  return withProjectLive(allowed);
}

function getStaffProfileByEmail(email) {
  const normalized = (email || "").toString().trim().toLowerCase();
  if (!normalized) return null;
  const isOverrideHead = (window.sgcuSystemAdminAccess?.isAdmin(normalized) || window.sgcuSystemAdminAccess?.isLegacyHead(normalized));
  const isCurrentUserApproved =
    currentStaffApprovalState.email === normalized && currentStaffApprovalState.hasApproved === true;
  const hasRealProfile = staffEmails.has(normalized);
  if (!isOverrideHead && !hasRealProfile && !isCurrentUserApproved) return null;
  const profile = staffProfilesByEmail[normalized] || {};
  if (profile.retentionNoActivePositions && !isOverrideHead) return null;
  if (isOverrideHead) {
    return {
      email: normalized,
      position: profile.position || (window.sgcuSystemAdminAccess?.isAdmin(normalized) ? "แอดมินระบบ" : "เหรัญญิก"),
      nick: profile.nick || "",
      role: "0",
      divisionCodeYY: "00",
      divisionCodesYY: ["00"],
      positionCodeYY: "00",
      positionCode: (profile.positionCode || "").toString(),
      allowedPages: normalizeAllowedStaffPages(profile.allowedPages, "00"),
      positions: Array.isArray(profile.positions) ? profile.positions : []
    };
  }
  const approvalYY = Array.isArray(currentStaffApprovalState.approvedDivisionCodesYY)
    ? currentStaffApprovalState.approvedDivisionCodesYY
    : [];
  const profileYY = resolveStaffDivisionCodesYY(profile);
  const mergedYY = Array.from(new Set([...profileYY, ...approvalYY].map((item) => normalizeDivisionCodeYY(item)).filter(Boolean)));
  const effectiveYY = mergedYY[0] || resolveStaffDivisionCodeYY(profile);

  return {
    email: normalized,
    position: profile.position || "",
    nick: profile.nick || "",
    role: (() => {
      const yyList = mergedYY.length ? mergedYY : resolveStaffDivisionCodesYY(profile);
      const baseRole = normalizeStaffRoleCode(profile.role);
      if (baseRole) return baseRole;
      return yyList.includes("00") ? "0" : "1";
    })(),
    divisionCodeYY: effectiveYY,
    divisionCodesYY: mergedYY.length ? mergedYY : resolveStaffDivisionCodesYY(profile),
    positionCodeYY: effectiveYY,
    positionCode: (profile.positionCode || "").toString(),
    allowedPages: normalizeAllowedStaffPages(profile.allowedPages, effectiveYY),
    positions: Array.isArray(profile.positions) ? profile.positions : []
  };
}

function getCurrentPageFromHash() {
  return (window.location.hash || "#home").replace("#", "");
}

function isNavPageVisible(page) {
  return getAllowedPagesForCurrentState().has(page);
}

// Capture only the visible menu labels, keeping the live navigation immediately usable.
function captureStaffModeMenu() {
  document.querySelectorAll("[data-staff-mode-snapshot]").forEach(snapshot => snapshot.remove());
  const items = Array.from(document.querySelectorAll(
    ".desktop-nav-role > a, .desktop-nav-role > .nav-group > .nav-group-toggle, .desktop-nav-role > .nav-group.is-single > .nav-group-menu > a, .mobile-bottom-role > a"
  ));
  items.forEach(item => item.getAnimations?.().forEach(animation => {
    if (animation.id === "staff-mode-item") animation.cancel();
  }));
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  // Mobile animates the live touch slots; copying their computed styles is expensive.
  if (items.some(item => item.closest(".mobile-bottom-role") && item.getClientRects().length)) return null;
  const snapshot = document.createElement("div");
  snapshot.dataset.staffModeSnapshot = "";
  snapshot.setAttribute("aria-hidden", "true");
  snapshot.inert = true;
  snapshot.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:1000;overflow:hidden;";
  items.filter(item => item.getClientRects().length).forEach(item => {
    const rect = item.getBoundingClientRect();
    const clone = item.cloneNode(true);
    const originals = [item, ...item.querySelectorAll("*")];
    [clone, ...clone.querySelectorAll("*")].forEach((node, index) => {
      const computed = getComputedStyle(originals[index]);
      for (const property of computed) node.style.setProperty(property, computed.getPropertyValue(property));
      for (const attribute of Array.from(node.attributes)) {
        if (attribute.name === "id" || attribute.name.startsWith("data-") || attribute.name.startsWith("on")) {
          node.removeAttribute(attribute.name);
        }
      }
      node.style.pointerEvents = "none";
      node.style.transition = "none";
      node.style.animation = "none";
    });
    Object.assign(clone.style, {
      position: "absolute", left: `${rect.left}px`, top: `${rect.top}px`,
      width: `${rect.width}px`, height: `${rect.height}px`, margin: "0", transform: "none"
    });
    snapshot.append(clone);
  });
  return snapshot.childElementCount ? snapshot : null;
}

let staffModeFeedbackMode = null;

function renderStaffModeFeedback(mode, available, animateMenu = false, snapshot = null) {
  const sameMode = staffModeFeedbackMode === mode;
  staffModeFeedbackMode = mode;
  const toggle = document.getElementById("staffModeToggle");
  const feedback = document.getElementById("staffModeFeedback");
  if (toggle) toggle.dataset.mode = mode;
  document.querySelectorAll("[data-staff-mode]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.staffMode === mode));
  });
  if (feedback) {
    feedback.hidden = !available;
    if (available) feedback.textContent = `ขณะนี้อยู่ในโหมด${mode === "staff" ? "สตาฟ" : "ทั่วไป"}`;
  }
  // Background profile/count refreshes must not interrupt the current transition.
  if (sameMode && available && !animateMenu &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.querySelectorAll("[data-staff-mode-snapshot]").forEach(old => old.remove());
  const items = Array.from(document.querySelectorAll(
    ".desktop-nav-role > a, .desktop-nav-role > .nav-group > .nav-group-toggle, .desktop-nav-role > .nav-group.is-single > .nav-group-menu > a, .mobile-bottom-role > a"
  ));
  items.forEach(item => item.getAnimations?.().forEach(animation => {
    if (animation.id === "staff-mode-item") animation.cancel();
  }));
  if (!available || !animateMenu || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const mobile = items.some(item => item.closest(".mobile-bottom-role") && item.getClientRects().length);
  if (mobile) {
    items.filter(item => item.closest(".mobile-bottom-role") && item.getClientRects().length && item.animate)
      .forEach(item => item.animate([
        { opacity: 0, transform: "translateY(14px)" },
        { opacity: 1, transform: getComputedStyle(item).transform }
      ], { id: "staff-mode-item", duration: 440, easing: "ease-in-out" }));
    return;
  }
  if (!snapshot?.animate) return;
  const incoming = captureStaffModeMenu();
  if (!incoming) return;
  const direction = mode === "staff" ? 1 : -1;
  const duration = 780;
  const boundsOf = layer => ({
    left: Math.min(...Array.from(layer.children, label => parseFloat(label.style.left))),
    right: Math.max(...Array.from(layer.children, label =>
      parseFloat(label.style.left) + parseFloat(label.style.width)))
  });
  const oldBounds = boundsOf(snapshot);
  const newBounds = boundsOf(incoming);
  const labels = [...snapshot.children, ...incoming.children];
  const left = Math.max(0, Math.min(...labels.map(label => parseFloat(label.style.left))) - 8);
  const top = Math.min(...labels.map(label => parseFloat(label.style.top))) - 4;
  const right = Math.min(window.innerWidth, Math.max(...labels.map(label =>
    parseFloat(label.style.left) + parseFloat(label.style.width))) + 8);
  const bottom = Math.max(...labels.map(label => parseFloat(label.style.top) + parseFloat(label.style.height))) + 4;
  // Keep the two rows adjacent even when their widths and alignment differ.
  const gap = 16;
  const distance = direction === 1
    ? oldBounds.right - newBounds.left + gap
    : newBounds.right - oldBounds.left + gap;
  const clipFor = bounds => `inset(0 ${Math.max(0, right - bounds.right - 8)}px 0 ${Math.max(0, bounds.left - left - 8)}px)`;
  const stage = document.createElement("div");
  stage.dataset.staffModeSnapshot = "";
  stage.setAttribute("aria-hidden", "true");
  stage.inert = true;
  Object.assign(stage.style, {
    position: "fixed", left: `${left}px`, top: `${top}px`, width: `${right - left}px`,
    height: `${bottom - top}px`, overflow: "hidden", pointerEvents: "none", zIndex: "1000",
    maskImage: "linear-gradient(to right, transparent, #000 8px, #000 calc(100% - 8px), transparent)"
  });
  for (const layer of [snapshot, incoming]) {
    layer.removeAttribute("data-staff-mode-snapshot");
    Object.assign(layer.style, {
      position: "absolute", inset: "auto", left: `${-left}px`, top: `${-top}px`,
      width: `${window.innerWidth}px`, height: `${window.innerHeight}px`, overflow: "visible"
    });
    stage.append(layer);
  }
  document.body.append(stage);
  const options = { duration, easing: "cubic-bezier(.4,0,.2,1)" };
  const animations = [
    // Follow the actual row width so no outgoing labels remain beside a shorter new row.
    stage.animate([{ clipPath: clipFor(oldBounds) }, { clipPath: clipFor(newBounds) }], options),
    snapshot.animate([{ transform: "translateX(0)" }, { transform: `translateX(${-direction * distance}px)` }], options),
    incoming.animate([{ transform: `translateX(${direction * distance}px)` }, { transform: "translateX(0)" }], options)
  ];
  // The real menu is already in the new mode; only its decorative copy moves.
  items.filter(item => item.getClientRects().length && item.animate).forEach(item => {
    animations.push(item.animate([{ opacity: 0 }, { opacity: 0 }], {
      id: "staff-mode-item", duration
    }));
  });
  const finish = () => {
    stage.remove();
    animations.forEach(animation => animation.cancel());
    document.removeEventListener("pointerdown", finish, true);
    document.removeEventListener("focusin", finish, true);
    window.removeEventListener("resize", finish);
    window.removeEventListener("scroll", finish, true);
  };
  // Restore live labels before interaction, or if their viewport position changes.
  document.addEventListener("pointerdown", finish, true);
  document.addEventListener("focusin", finish, true);
  window.addEventListener("resize", finish);
  window.addEventListener("scroll", finish, true);
  Promise.all(animations.map(animation => animation.finished)).then(finish, finish);
}

function applyStaffViewMode() {
  const canShowStaffMode = hasNavigableStaffPages(staffAuthUser);
  if (!canShowStaffMode && staffViewMode === "staff") {
    staffViewMode = "normal";
  }
  const staffMode = canShowStaffMode && staffViewMode === "staff";
  const suppressStaffApplicationRedirect = window.__sgcuStaffApplicationFlowActive === true;
  updateNavVisibility(isUserAuthenticated);
  syncRoleNavContainers();
  updateNavForStaff(staffMode ? staffAuthUser : null);

  if (staffModeToggleEl) {
    staffModeToggleEl.style.display = canShowStaffMode ? "inline-grid" : "none";
  }
  staffModeBtns.forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.staffMode === staffViewMode);
  });
  renderStaffModeFeedback(staffViewMode, canShowStaffMode);
  window.sgcuWorkPaintCounts?.(staffViewMode);

  // Shared pages such as login stay open even when their old nav container is hidden.
  if (!isNavPageVisible(getCurrentPageFromHash()) && !suppressStaffApplicationRedirect) {
    goToFirstVisibleNavPageWithPreference(null);
  }
}

function setStaffViewMode(mode) {
  if (mode !== "staff" && mode !== "normal") return;
  if (staffViewMode === mode) return;
  const previousMode = staffViewMode;
  const snapshot = captureStaffModeMenu();
  staffViewMode = mode;
  applyStaffViewMode();
  if (staffViewMode !== previousMode) {
    renderStaffModeFeedback(staffViewMode, hasNavigableStaffPages(staffAuthUser), true, snapshot);
    window.animateRequestListTransition?.(document.querySelector('.page-view.active[data-page="login"] .login-shell'));
  }
}

function updateNavForStaff(staffUser) {
  if (!navLinksAll.length || !staffUser) return;
  if (staffViewMode !== "staff") return;

  // Use the same effective permissions as routing, including system-admin grants.
  const allowedStaffPages = getAllowedPagesForCurrentState();

  navLinksAll.forEach((link) => {
    const page = link.dataset.page || "";
    link.style.display = allowedStaffPages.has(page) ? "" : "none";
  });

  const desktopGeneral = document.getElementById("desktopNavGeneral");
  const desktopStaff = document.getElementById("desktopNavStaff");
  if (desktopGeneral) desktopGeneral.style.display = "none";
  if (desktopStaff) desktopStaff.style.display = "flex";

  syncDesktopNavGroupVisibility();
  syncMobileNavGroupVisibility();
  syncMobileBottomNavVisibility();
}

function getPreferredPageForState(isAuth) {
  if (isAuth && !!staffAuthUser && staffViewMode === "staff") return "dashboard-staff";
  if (isAuth) return "home";
  return "home";
}

function goToFirstVisibleNavPageWithPreference(preferredPage) {
  if (!navLinksAll.length) return;

  function isVisible(link) {
    return link && link.style.display !== "none" && link.offsetParent !== null;
  }

  let targetPage = preferredPage;
  if (targetPage) {
    const preferredLink = navLinksAll.find(
      (link) => link.dataset.page === targetPage && isVisible(link)
    );
    if (!preferredLink) {
      targetPage = null;
    }
  }

  if (!targetPage) {
    const first = navLinksAll.find(isVisible);
    targetPage = first?.dataset.page;
  }

  if (!targetPage) return;

  const targetHash = `#${targetPage}`;
  if (window.location.hash !== targetHash) {
    window.location.hash = targetHash;
  } else {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }
}

function initAuthUI() {
  const loginProfileCardEl = document.getElementById("loginProfileCard");
  const loginHelpApplyBtnEl = document.getElementById("loginHelpApplyBtn");
  const budgetRepresentativeApplyBtnEl = document.getElementById("budgetRepresentativeApplyBtn");
  const loginHeroEl = document.querySelector(".login-hero");
  const loginHeroContentEl = document.getElementById("loginHeroContent");
  const authAlertModalEl = document.getElementById("authAlertModal");
  const authAlertMessageEl = document.getElementById("authAlertMessage");
  const authAlertCloseEl = document.getElementById("authAlertClose");

  if (!window.sgcuAuth) {
    const panel = document.getElementById("authPanel");
    if (panel) {
      panel.style.display = "none";
    }
    if (loginPageStatusEl) {
      loginPageStatusEl.textContent = "ปิดใช้งานการเข้าสู่ระบบ (ระบบยืนยันตัวตนถูกถอดออก)";
    }
    if (loginPageGoogleBtnEl) {
      loginPageGoogleBtnEl.style.display = "none";
      loginPageGoogleBtnEl.disabled = true;
    }
    if (loginPageLogoutBtnEl) {
      loginPageLogoutBtnEl.style.display = "none";
      loginPageLogoutBtnEl.disabled = true;
    }
    if (loginHelpApplyBtnEl) {
      loginHelpApplyBtnEl.hidden = true;
    }
    if (budgetRepresentativeApplyBtnEl) {
      budgetRepresentativeApplyBtnEl.hidden = true;
    }
    if (loginProfileCardEl) {
      loginProfileCardEl.hidden = true;
    }
    if (loginHeroEl) {
      loginHeroEl.classList.remove("is-authenticated");
    }
    if (loginHeroContentEl) {
      loginHeroContentEl.hidden = false;
    }
    if (loginBtnEl) {
      loginBtnEl.style.display = "none";
      loginBtnEl.disabled = true;
    }
    if (logoutBtnEl) {
      logoutBtnEl.style.display = "none";
      logoutBtnEl.disabled = true;
    }
    if (mobileLogoutBtnEl) {
      mobileLogoutBtnEl.style.display = "none";
      mobileLogoutBtnEl.disabled = true;
    }
    return;
  }

  const {
    auth,
    GoogleAuthProvider,
    signInWithPopup,
    signOut,
    onAuthStateChanged,
    isAllowedAuthEmail = () => true,
    isAllowedAuthEmailAsync = async (email) => isAllowedAuthEmail(email),
    getAuthEmailRequirementMessage = () => "บัญชีนี้ไม่ได้รับอนุญาตให้เข้าสู่ระบบ"
  } = window.sgcuAuth;

  if (!auth) return;
  const AUTH_SESSION_KEY = "sgcu_auth_session_started_at";
  const LOGIN_PROFILE_STORAGE_KEY = "sgcu_user_profile_by_email_v1";
  const LEGACY_LOGIN_PROFILE_STORAGE_KEY = "sgcu_borrow_profile_by_email_v1";
  const appConfig = typeof SGCU_APP_CONFIG === "object" && SGCU_APP_CONFIG ? SGCU_APP_CONFIG : {};
  const firestoreCollections = appConfig.firestore?.collections || {};
  const USER_PROFILE_COLLECTION = firestoreCollections.userProfiles || "userProfiles";
  const sessionMaxAgeMs =
    typeof AUTH_SESSION_MAX_AGE_MS === "number" &&
    Number.isFinite(AUTH_SESSION_MAX_AGE_MS) &&
    AUTH_SESSION_MAX_AGE_MS > 0
      ? AUTH_SESSION_MAX_AGE_MS
      : 7 * 24 * 60 * 60 * 1000;

  function readAuthSession() {
    try {
      const raw = window.localStorage?.getItem(AUTH_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const startedAt = Number(parsed?.startedAt);
      const uid = (parsed?.uid || "").toString();
      if (!uid || !Number.isFinite(startedAt) || startedAt <= 0) return null;
      return { uid, startedAt };
    } catch (err) {
      return null;
    }
  }

  function writeAuthSession(uid, startedAt) {
    if (!uid || !Number.isFinite(startedAt)) return;
    try {
      window.localStorage?.setItem(
        AUTH_SESSION_KEY,
        JSON.stringify({ uid, startedAt })
      );
    } catch (err) {
      // ignore write errors (private mode / quota)
    }
  }

  function clearAuthSession() {
    try {
      window.localStorage?.removeItem(AUTH_SESSION_KEY);
    } catch (err) {
      // ignore remove errors
    }
  }

  const loginProfileOrganizationEl = document.getElementById("loginProfileOrganization");
  function getLoginTemporaryAccess(email = auth.currentUser?.email || "") {
    return window.sgcuAuth?.getTemporaryAuthAccess?.(email) || null;
  }

  const loginProfileFormEl = document.getElementById("loginProfileForm");
  const loginProfileStudentFieldsEl = document.getElementById("loginProfileStudentFields");
  const loginProfileFirstNameEl = document.getElementById("loginProfileFirstName");
  const loginProfileLastNameEl = document.getElementById("loginProfileLastName");
  const loginProfileNicknameEl = document.getElementById("loginProfileNickname");
  const loginProfileStudentIdEl = document.getElementById("loginProfileStudentId");
  const loginProfileStudentIdWarningEl = document.getElementById("loginProfileStudentIdWarning");
  const loginProfileFacultyEl = document.getElementById("loginProfileFaculty");
  const loginProfileFacultyWarningEl = document.getElementById("loginProfileFacultyWarning");
  const loginProfileYearEl = document.getElementById("loginProfileYear");
  const loginProfileYearWarningEl = document.getElementById("loginProfileYearWarning");
  const loginProfileContactRowEl = document.getElementById("loginProfileContactRow");
  const loginProfilePhoneEl = document.getElementById("loginProfilePhone");
  const loginProfilePhoneLabelEl = document.getElementById("loginProfilePhoneLabel");
  const loginProfileLineIdEl = document.getElementById("loginProfileLineId");
  const loginProfileLineIdLabelEl = document.getElementById("loginProfileLineIdLabel");
  const loginProfileSaveBtnEl = document.getElementById("loginProfileSaveBtn");
  const loginProfileStatusEl = document.getElementById("loginProfileStatus");
  const loginProfileFirstLoginPromptEl = document.getElementById("loginProfileFirstLoginPrompt");
  let loginProfileLoadedForEmail = "";
  let loginProfileLoadedWithTemporaryAccess = false;
  let loginProfileLoadSeq = 0;
  const loginProfileFacultyMap = {
    "21": "วิศวกรรมศาสตร์",
    "22": "อักษรศาสตร์",
    "23": "วิทยาศาสตร์",
    "24": "รัฐศาสตร์",
    "25": "สถาปัตยกรรมศาสตร์",
    "26": "พาณิชยศาสตร์และการบัญชี",
    "27": "ครุศาสตร์",
    "28": "นิเทศศาสตร์",
    "29": "เศรษฐศาสตร์",
    "30": "แพทยศาสตร์",
    "31": "สัตวแพทย์ศาสตร์",
    "32": "ทันตแพทย์ศาสตร์",
    "33": "เภสัชศาสตร์",
    "34": "นิติศาสตร์",
    "35": "ศิลปกรรมศาสตร์",
    "37": "สหเวชศาสตร์",
    "38": "จิตวิทยา",
    "39": "วิทยาศาสตร์การกีฬา",
    "40": "เกษตรและบูรณาการ",
    "56": "สถาบันนวัตกรรมบูรณาการฯ"
  };

  const profileStore = window.sgcuFirestore || {};
  const STAFF_PROFILE_COLLECTION = firestoreCollections.staffProfiles || "staffProfiles";
  const remoteStaffProfileLoadingEmails = new Set();
  let tourStaffApprovalReady = false;
  let tourCatalogReady = false;
  window.sgcuTourAccount = () => ({
    user: auth.currentUser,
    type: currentUserProfileType,
    mode: staffViewMode,
    staffApproved: !!staffAuthUser,
    representativeApproved: currentRepresentativeApprovalState.loaded && currentRepresentativeApprovalState.hasApproved,
    representativeApprovedAt: currentRepresentativeApprovalState.approvedAt,
    staffPages: staffAuthUser ? Array.from(getAllowedStaffPagesByProfile(staffAuthUser)) : [],
    staffPageApprovedAt: getTourStaffApprovalTimes(),
    pages: Array.from(getAllowedPagesForCurrentState()),
    generalPages: Array.from(getAllowedPagesForCurrentState("normal")),
    replayStaffPages: staffAuthUser ? Array.from(getAllowedPagesForCurrentState("staff")) : [],
    ready: tourStaffApprovalReady && currentRepresentativeApprovalState.loaded &&
      (!staffAuthUser || tourCatalogReady) && remoteStaffProfileLoadingEmails.size === 0
  });


  function getTourStaffApprovalTimes() {
    const email = (auth.currentUser?.email || '').toLowerCase();
    const profile = staffProfilesByEmail[email] || {};
    const positions = Array.isArray(profile.positions) ? profile.positions : [];
    const grants = positions.length ? positions.map(entry => ({
      pages: Array.from(getAllowedStaffPagesByProfile({ positions: [entry] })),
      approvedAt: entry.approvedAt
    })) : [{ pages: staffAuthUser ? Array.from(getAllowedStaffPagesByProfile(staffAuthUser)) : [], approvedAt: profile.approvedAt }];
    const times = {};
    grants.forEach(grant => {
      const value = grant.approvedAt;
      const date = typeof value?.toMillis === 'function' ? value.toMillis() :
        typeof value?.seconds === 'number' ? value.seconds * 1000 : Date.parse(value || '') || 0;
      grant.pages.forEach(page => { times[page] = page in times ? Math.min(times[page], date) : date; });
    });
    return times;
  }

  function normalizeAccountEmail(email) {
    const normalized = (email || "").toString().trim().toLowerCase();
    const match = normalized.match(/^(\d{10})@(student|alumni)\.chula\.ac\.th$/);
    return match ? `${match[1]}@student.chula.ac.th` : normalized;
  }

  function getStudentIdFromEmail(email) {
    return (email || "").toString().trim().match(/^(\d{10})@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*chula\.ac\.th$/i)?.[1] || "";
  }

  function isAlumniChulaEmail(email) {
    return /^\d{10}@alumni\.chula\.ac\.th$/i.test((email || "").toString().trim());
  }

  window.sgcuNormalizeAccountEmail = normalizeAccountEmail;
  window.sgcuIsAlumniChulaEmail = isAlumniChulaEmail;

  function canUseRemoteProfileStore() {
    return !!(
      profileStore.db &&
      profileStore.doc &&
      profileStore.getDoc &&
      profileStore.setDoc &&
      profileStore.serverTimestamp
    );
  }

  function canUseRemoteStaffProfileStore() {
    return !!(
      profileStore.db &&
      profileStore.doc &&
      profileStore.getDoc
    );
  }

  function watchStaffPositionAccessCatalog() {
    if (typeof unsubscribeStaffPositionAccess === "function") return;
    if (
      !profileStore.db ||
      !profileStore.collection ||
      !profileStore.onSnapshot
    ) return;

    unsubscribeStaffPositionAccess = profileStore.onSnapshot(
      profileStore.collection(profileStore.db, (globalThis.sgcuPeopleLayout?.collection("staffPositionCatalog") || "staffPositionCatalog")),
      (snapshot) => {
        const nextByName = {};
        const nextByCode = {};
        (snapshot?.docs || []).forEach((docSnap) => {
          const data = docSnap.data() || {};
          const nameKey = (data.name || "").toString().trim().toLowerCase();
          const yy = normalizeDivisionCodeYY(data.divisionCodeYY || "");
          const zz = normalizeDivisionCodeYY(data.levelCodeZZ || "");
          const pages = normalizeAllowedStaffPages(data.allowedPages, yy);
          if (nameKey) nextByName[nameKey] = pages;
          if (yy && zz) nextByCode[`${yy}.${zz}`] = pages;
        });
        tourCatalogReady = true;
        staffPositionAccessByName = nextByName;
        staffPositionAccessByCode = nextByCode;
        if (auth.currentUser) {
          refreshAuthDisplay(auth.currentUser);
        }
      },
      () => {
        tourCatalogReady = true;
        staffPositionAccessByName = {};
        staffPositionAccessByCode = {};
      }
    );
  }

  function resetCurrentStaffApprovalWatcher() {
    if (typeof unsubscribeCurrentStaffApproval === "function") {
      try {
        unsubscribeCurrentStaffApproval();
      } catch (_) {
        // ignore unsubscribe errors
      }
    }
    unsubscribeCurrentStaffApproval = null;
    tourStaffApprovalReady = false;
    currentStaffApprovalState.email = "";
    currentStaffApprovalState.hasApproved = false;
    currentStaffApprovalState.approvedDivisionCodesYY = [];
  }

  function resetCurrentRepresentativeApprovalWatcher() {
    if (typeof unsubscribeCurrentRepresentativeApproval === "function") {
      try {
        unsubscribeCurrentRepresentativeApproval();
      } catch (_) {
        // ignore unsubscribe errors
      }
    }
    unsubscribeCurrentRepresentativeApproval = null;
    currentRepresentativeApprovalState.email = "";
    currentRepresentativeApprovalState.approvedAt = 0;
    currentRepresentativeApprovalState.hasApproved = false;
    currentRepresentativeApprovalState.loaded = false;
  }

  function applyRepresentativeApprovalRows(normalizedEmail, rows = []) {
    currentRepresentativeApprovalState.email = normalizedEmail;
    const approvedRows = rows.filter((item) => {
      const status = (item.status || "").toString().trim().toLowerCase();
      const requestType = (item.requestType || "").toString().trim();
      const applicantEmail = (item?.applicant?.email || item.applicantEmail || "").toString().trim().toLowerCase();
      return (
        status === "approved" &&
        requestType === "organization_representative" &&
        applicantEmail === normalizedEmail &&
        isCurrentRepresentativeAcademicYear(item)
      );
    });
    currentRepresentativeApprovalState.hasApproved = approvedRows.length > 0;
    currentRepresentativeApprovalState.approvedAt = Math.max(0, ...approvedRows.map(item => {
      const value = item.reviewedAt || item.approvedAt;
      return typeof value?.toMillis === 'function' ? value.toMillis() :
        typeof value?.seconds === 'number' ? value.seconds * 1000 : Date.parse(value || '') || 0;
    }));
    currentRepresentativeApprovalState.loaded = true;
    refreshAuthDisplay(auth.currentUser || null);
  }

  function watchCurrentRepresentativeApproval(firebaseUser) {
    const firestore = window.sgcuFirestore || {};
    const normalizedEmail = (firebaseUser?.email || "").toString().trim().toLowerCase();
    if (!normalizedEmail) {
      resetCurrentRepresentativeApprovalWatcher();
      refreshAuthDisplay(firebaseUser || null);
      return;
    }
    if (
      !firestore.db ||
      !firestore.collection ||
      !firestore.query ||
      !firestore.where ||
      !firestore.onSnapshot
    ) {
      resetCurrentRepresentativeApprovalWatcher();
      currentRepresentativeApprovalState.email = normalizedEmail;
      currentRepresentativeApprovalState.approvedAt = 0;
      currentRepresentativeApprovalState.hasApproved = false;
      currentRepresentativeApprovalState.loaded = true;
      refreshAuthDisplay(firebaseUser);
      return;
    }
    if (
      currentRepresentativeApprovalState.email === normalizedEmail &&
      typeof unsubscribeCurrentRepresentativeApproval === "function"
    ) {
      return;
    }

    resetCurrentRepresentativeApprovalWatcher();
    currentRepresentativeApprovalState.email = normalizedEmail;
    currentRepresentativeApprovalState.approvedAt = 0;
    currentRepresentativeApprovalState.hasApproved = false;
    currentRepresentativeApprovalState.loaded = false;

    const listQuery = firestore.query(
      firestore.collection(firestore.db, window.sgcuOrganizationLayout?.collection("organizationRepresentativeApplications") || firestoreCollections.organizationRepresentativeApplications || "organizationRepresentativeApplications"),
      firestore.where("applicantEmail", "==", normalizedEmail)
    );
    unsubscribeCurrentRepresentativeApproval = firestore.onSnapshot(
      listQuery,
      (snapshot) => {
        const rows = [];
        (snapshot?.docs || []).forEach((docSnap) => {
          rows.push(docSnap.data() || {});
        });
        applyRepresentativeApprovalRows(normalizedEmail, rows);
      },
      () => {
        currentRepresentativeApprovalState.email = normalizedEmail;
        currentRepresentativeApprovalState.approvedAt = 0;
        currentRepresentativeApprovalState.hasApproved = false;
        currentRepresentativeApprovalState.loaded = true;
        refreshAuthDisplay(auth.currentUser || firebaseUser || null);
      }
    );
  }

  function watchCurrentStaffApproval(firebaseUser) {
    const firestore = window.sgcuFirestore || {};
    const normalizedEmail = (firebaseUser?.email || "").toString().trim().toLowerCase();
    const normalizedUid = (firebaseUser?.uid || "").toString().trim();
    if (!normalizedEmail) {
      resetCurrentStaffApprovalWatcher();
      refreshAuthDisplay(firebaseUser || null);
      return;
    }
    if (
      !firestore.db ||
      !firestore.collection ||
      !firestore.query ||
      !firestore.where ||
      !firestore.onSnapshot
    ) {
      currentStaffApprovalState.email = normalizedEmail;
      tourStaffApprovalReady = true;
      currentStaffApprovalState.hasApproved = true;
      currentStaffApprovalState.approvedDivisionCodesYY = [];
      refreshAuthDisplay(firebaseUser);
      return;
    }
    if (currentStaffApprovalState.email === normalizedEmail && typeof unsubscribeCurrentStaffApproval === "function") {
      return;
    }

    resetCurrentStaffApprovalWatcher();
    currentStaffApprovalState.email = normalizedEmail;
    currentStaffApprovalState.hasApproved = false;
    currentStaffApprovalState.approvedDivisionCodesYY = [];
    const snapshotByKey = new Map();
    const tourResolvedQueries = new Set();

    const applyMergedState = () => {
      tourStaffApprovalReady = tourResolvedQueries.size >= (normalizedUid ? 2 : 1);
      const mergedDocs = Array.from(snapshotByKey.values()).flatMap((snap) => snap?.docs || []);
      const unique = new Map();
      mergedDocs.forEach((docSnap) => {
        const id = (docSnap?.id || "").toString();
        if (!id) return;
        if (!unique.has(id)) unique.set(id, docSnap);
      });
      const resolved = extractApprovedDivisionCodesFromDocs(Array.from(unique.values()));
      currentStaffApprovalState.email = normalizedEmail;
      currentStaffApprovalState.hasApproved = resolved.hasApproved;
      currentStaffApprovalState.approvedDivisionCodesYY = resolved.divisionCodesYY;
      refreshAuthDisplay(auth.currentUser || firebaseUser || null);
    };

    const listeners = [];
    const makeListener = (key, queryRef) => {
      const unsub = firestore.onSnapshot(
        queryRef,
        (snapshot) => {
          tourResolvedQueries.add(key);
          snapshotByKey.set(key, snapshot);
          applyMergedState();
        },
        () => {
          tourResolvedQueries.add(key);
          snapshotByKey.delete(key);
          applyMergedState();
        }
      );
      listeners.push(unsub);
    };

    const qByEmail = firestore.query(
      firestore.collection(firestore.db, (globalThis.sgcuPeopleLayout?.collection("staffApplications") || "staffApplications")),
      firestore.where("applicantEmail", "==", normalizedEmail)
    );
    makeListener("email", qByEmail);

    if (normalizedUid) {
      const qByUid = firestore.query(
        firestore.collection(firestore.db, (globalThis.sgcuPeopleLayout?.collection("staffApplications") || "staffApplications")),
        firestore.where("applicantUid", "==", normalizedUid)
      );
      makeListener("uid", qByUid);
    }

    unsubscribeCurrentStaffApproval = () => {
      listeners.forEach((fn) => {
        try { fn?.(); } catch (_) {}
      });
    };
  }

  async function hydrateStaffProfileFromRemote(email) {
    const normalizedEmail = (email || "").toString().trim().toLowerCase();
    if (!normalizedEmail) return;
    if (remoteStaffProfileLoadingEmails.has(normalizedEmail)) return;
    if (!canUseRemoteStaffProfileStore()) return;
    remoteStaffProfileLoadingEmails.add(normalizedEmail);

    try {
      const ref = profileStore.doc(profileStore.db, STAFF_PROFILE_COLLECTION, normalizedEmail);
      const snap = await profileStore.getDoc(ref);
      if (snap?.exists()) {
        const data = snap.data() || {};
        const remotePositions = Array.isArray(data.positions) ? data.positions : [];
        const derivedRoleFromPositions = resolveStaffDivisionCodesYY({ positions: remotePositions }).includes("00") ? "0" : "";
        const remoteRole = normalizeStaffRoleCode(data.role || derivedRoleFromPositions || "");
        const remotePosition = (data.position || "").toString().trim();
        const remoteNick = (data.nick || "").toString().trim();
        const remotePositionCode = (data.positionCode || "").toString().trim();
        const remoteDivisionCodeYY = resolveStaffDivisionCodeYY({
          positions: remotePositions,
          divisionCodeYY: data.divisionCodeYY,
          positionCodeYY: data.positionCodeYY,
          positionCode: remotePositionCode
        });

        if (staffEmails instanceof Set) {
          staffEmails.add(normalizedEmail);
        }
        staffProfilesByEmail[normalizedEmail] = {
          ...(staffProfilesByEmail[normalizedEmail] || {}),
          position: remotePosition,
          nick: remoteNick,
          role: remoteRole,
          positionCode: remotePositionCode,
          divisionCodeYY: remoteDivisionCodeYY,
          positionCodeYY: remoteDivisionCodeYY,
          allowedPages: normalizeAllowedStaffPages(data.allowedPages, remoteDivisionCodeYY),
          positions: remotePositions,
          retentionNoActivePositions: data.retentionNoActivePositions === true,
          retentionAccessExpiresAt: data.retentionAccessExpiresAt || null,
          retentionHeadExpiresAt: data.retentionHeadExpiresAt || null,
          approvedAt: data.approvedAt || null
        };

        if ((auth.currentUser?.email || "").toString().trim().toLowerCase() === normalizedEmail) {
          refreshAuthDisplay(auth.currentUser);
        }
      } else if (!(window.sgcuSystemAdminAccess?.isAdmin(normalizedEmail) || window.sgcuSystemAdminAccess?.isLegacyHead(normalizedEmail))) {
        if (staffEmails instanceof Set) {
          staffEmails.delete(normalizedEmail);
        }
        delete staffProfilesByEmail[normalizedEmail];
        if ((auth.currentUser?.email || "").toString().trim().toLowerCase() === normalizedEmail) {
          refreshAuthDisplay(auth.currentUser);
        }
      }
    } catch (_) {
      // ignore remote profile read failures
    } finally {
      remoteStaffProfileLoadingEmails.delete(normalizedEmail);
    }
  }

  function buildRemoteProfileRef(firebaseUser) {
    if (!canUseRemoteProfileStore()) return null;
    const uid = (firebaseUser?.uid || "").toString().trim();
    if (!uid) return null;
    return profileStore.doc(profileStore.db, USER_PROFILE_COLLECTION, uid);
  }

  async function readRemoteLoginProfile(firebaseUser) {
    try {
      const ref = buildRemoteProfileRef(firebaseUser);
      if (!ref) return null;
      const snap = await profileStore.getDoc(ref);
      if (!snap?.exists()) return null;
      const data = snap.data() || {};
      return data && typeof data === "object" ? data : null;
    } catch (_) {
      return null;
    }
  }

  async function writeRemoteLoginProfile(firebaseUser, profileData) {
    const ref = buildRemoteProfileRef(firebaseUser);
    if (!ref) return { ok: false, code: "store-not-ready" };
    try {
      await profileStore.setDoc(
        ref,
        {
          ...(profileData || {}),
          uid: (firebaseUser?.uid || "").toString(),
          email: (firebaseUser?.email || "").toString().trim().toLowerCase(),
          authEmail: (firebaseUser?.email || "").toString().trim().toLowerCase(),
          accountEmail: normalizeAccountEmail(firebaseUser?.email || ""),
          updatedAt: profileStore.serverTimestamp()
        },
        { merge: true }
      );
      return { ok: true, code: "" };
    } catch (err) {
      const code = (err?.code || "unknown").toString();
      console.error("save user profile to firestore failed - app.sorting-auth.js:1887", err);
      return { ok: false, code };
    }
  }

  function readLoginProfiles() {
    try {
      const rawPrimary = window.localStorage?.getItem(LOGIN_PROFILE_STORAGE_KEY);
      const rawLegacy = window.localStorage?.getItem(LEGACY_LOGIN_PROFILE_STORAGE_KEY);
      const raw = rawPrimary || rawLegacy;
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      const profiles = parsed && typeof parsed === "object" ? parsed : {};
      const normalizedProfiles = {};
      Object.entries(profiles).forEach(([key, value]) => {
        const canonicalKey = normalizeAccountEmail(key);
        if (!canonicalKey) return;
        normalizedProfiles[canonicalKey] = {
          ...(normalizedProfiles[canonicalKey] || {}),
          ...(value && typeof value === "object" ? value : {})
        };
      });
      const originalKeys = Object.keys(profiles).sort();
      const normalizedKeys = Object.keys(normalizedProfiles).sort();
      const hasCanonicalKeyChange = originalKeys.length !== normalizedKeys.length ||
        originalKeys.some((key, index) => key !== normalizedKeys[index]);
      if ((!rawPrimary && rawLegacy) || hasCanonicalKeyChange) {
        writeLoginProfiles(normalizedProfiles);
      }
      return normalizedProfiles;
    } catch (err) {
      return {};
    }
  }

  function writeLoginProfiles(profiles) {
    const safeProfiles = {};
    Object.entries(profiles || {}).forEach(([key, value]) => {
      const canonicalKey = normalizeAccountEmail(key);
      if (!canonicalKey) return;
      safeProfiles[canonicalKey] = value && typeof value === "object" ? value : {};
    });
    try {
      window.localStorage?.setItem(
        LOGIN_PROFILE_STORAGE_KEY,
        JSON.stringify(safeProfiles)
      );
    } catch (err) {
      // ignore localStorage errors
    }
    try {
      window.localStorage?.setItem(
        LEGACY_LOGIN_PROFILE_STORAGE_KEY,
        JSON.stringify(safeProfiles)
      );
    } catch (err) {
      // ignore localStorage errors
    }
  }

  function setLoginProfileStatus(text, color = "#6b7280", options = {}) {
    if (!loginProfileStatusEl) return;
    if (options.passive && ["dirty", "error", "warning", "success"].includes(loginProfileStatusEl.dataset.kind)) return;
    clearTimeout(loginProfileStatusEl.statusTimer);
    loginProfileStatusEl.statusExitAnimation?.cancel();
    loginProfileStatusEl.statusExitAnimation = null;
    loginProfileStatusEl.textContent = text || "";
    loginProfileStatusEl.dataset.kind = options.kind || (color === "#b45309" ? "warning" : color === "#b91c1c" ? "error" : "notice");
    const statusToken = {
      "#047857": "--profile-status-success",
      "#0f766e": "--profile-status-success",
      "#6b7280": "--profile-status-muted",
      "#b91c1c": "--profile-status-error",
      "#b45309": "--profile-status-warning"
    }[color];
    loginProfileStatusEl.style.color = statusToken ? `var(${statusToken}, ${color})` : color;
    if (text && options.autoHideMs) {
      loginProfileStatusEl.statusTimer = setTimeout(() => {
        if (loginProfileStatusEl.textContent === text && loginProfileStatusEl.dataset.kind === options.kind) {
          if (!loginProfileStatusEl.animate || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
            setLoginProfileStatus("");
            return;
          }
          const animation = loginProfileStatusEl.animate([
            { opacity: 1, height: `${loginProfileStatusEl.getBoundingClientRect().height}px`, marginBottom: "0px", transform: "translateY(0)", overflow: "hidden" },
            { opacity: 0, height: "0px", marginBottom: "-8px", transform: "translateY(-3px)", overflow: "hidden" }
          ], { duration: 260, easing: "ease-out", fill: "forwards" });
          loginProfileStatusEl.statusExitAnimation = animation;
          animation.finished.then(() => {
            if (loginProfileStatusEl.statusExitAnimation !== animation) return;
            if (loginProfileStatusEl.textContent === text && loginProfileStatusEl.dataset.kind === options.kind) setLoginProfileStatus("");
            else { animation.cancel(); loginProfileStatusEl.statusExitAnimation = null; }
          }).catch(() => {});
        }
      }, options.autoHideMs);
    }
  }

  function markLoginProfileDirty() {
    if (!loginProfileStatusEl) return;
    loginProfileStatusEl.editRevision = (loginProfileStatusEl.editRevision || 0) + 1;
    if (loginProfileStatusEl.dataset.kind !== "warning") {
      setLoginProfileStatus("มีการเปลี่ยนแปลงข้อมูล กดบันทึกเพื่ออัปเดต", "#6b7280", { kind: "dirty" });
    }
  }

  function hasSavedLoginProfileData(profile) {
    if (!profile || typeof profile !== "object") return false;
    return [
      "profileType",
      "firstName",
      "lastName",
      "nickname",
      "studentId",
      "faculty",
      "year",
      "phone",
      "lineId"
    ].some((key) => !(key === "profileType" && profile[key] === "temporary") && (profile[key] || "").toString().trim() !== "");
  }

  function isLoginProfileComplete(profile) {
    if (!profile || typeof profile !== "object") return false;
    const safeProfile = normalizeLoginProfileAcademicFields(profile);
    const profileType = (safeProfile.profileType || "student").toString().trim().toLowerCase();
    const firstName = (safeProfile.firstName || "").toString().trim();
    const lastName = (safeProfile.lastName || "").toString().trim();
    if (!firstName || !lastName) return false;
    if (profileType === "admin") return Boolean(safeProfile.nickname?.trim() && /^0\d{9}$/.test(safeProfile.phone || ""));
    if (profileType === "affairs") return true;
    if (profileType === "temporary") {
      return Boolean(getLoginTemporaryAccess(safeProfile.authEmail || safeProfile.email) &&
        (safeProfile.organization || "").trim() && /^0\d{9}$/.test(safeProfile.phone || ""));
    }

    const nickname = (safeProfile.nickname || "").toString().trim();
    const studentId = getStudentIdFromEmail(safeProfile.authEmail || safeProfile.email) || (safeProfile.studentId || "").toString().trim();
    const phone = (safeProfile.phone || "").toString().trim();
    const lineId = (safeProfile.lineId || "").toString().trim();
    const derived = deriveLoginProfileStudentMeta(studentId, {
      email: safeProfile.authEmail || safeProfile.email || ""
    });
    const faculty = (safeProfile.faculty || derived.faculty || "").toString().trim();
    const year = (safeProfile.year || derived.year || "").toString().trim();

    return Boolean(
      nickname &&
      /^[0-9]{10}$/.test(studentId) &&
      faculty &&
      year &&
      /^0\d{9}$/.test(phone) &&
      lineId
    );
  }

  function publishLoginProfileState(firebaseUser, profile = null, options = {}) {
    const authEmail = (firebaseUser?.email || profile?.authEmail || profile?.email || "").toString().trim().toLowerCase();
    const accountEmail = normalizeAccountEmail(authEmail || profile?.accountEmail || "");
    const isAuthenticated = !!firebaseUser;
    const isComplete = isAuthenticated ? isLoginProfileComplete({
      ...(profile || {}),
      authEmail,
      email: accountEmail,
      accountEmail
    }) : true;
    const state = {
      isAuthenticated,
      isComplete,
      isLoading: Boolean(options.isLoading),
      email: accountEmail,
      authEmail,
      message: isComplete
        ? ""
        : "กรุณากรอกและบันทึกข้อมูลบัญชีผู้ใช้ให้เรียบร้อยก่อนใช้งานส่วนอื่น"
    };
    window.sgcuLoginProfileState = state;
    if (isAuthenticated && isComplete) {
      setFirstLoginPromptVisible(false);
    }
    if (isAuthenticated) {
      setLoginProfileStatus(state.isLoading ? "กำลังโหลดข้อมูลผู้ใช้…" : state.message, "#6b7280", {
        kind: state.isLoading ? "loading" : "notice", passive: true
      });
    }
    window.dispatchEvent(new CustomEvent("sgcu:login-profile-state", { detail: state }));
    return state;
  }

  function setFirstLoginPromptVisible(isVisible) {
    const visible = !!isVisible;
    if (loginProfileFirstLoginPromptEl) {
      loginProfileFirstLoginPromptEl.hidden = !visible;
    }
    if (loginProfileCardEl) {
      loginProfileCardEl.classList.toggle("is-first-login", visible);
    }
    if (visible && !getLoginTemporaryAccess()) {
      currentUserProfileType = getLoginProfileType();
      applyLoginProfileTypeUI();
    }
  }

  function setLoginProfileEnabled(enabled) {
    const disabled = !enabled;
    if (loginProfileFormEl) {
      loginProfileFormEl.style.opacity = disabled ? "0.7" : "1";
    }
    if (loginProfileOrganizationEl) loginProfileOrganizationEl.disabled = disabled;
    if (loginProfileFirstNameEl) loginProfileFirstNameEl.disabled = disabled;
    if (loginProfileLastNameEl) loginProfileLastNameEl.disabled = disabled;
    if (loginProfileNicknameEl) loginProfileNicknameEl.disabled = disabled;
    if (loginProfileStudentIdEl) loginProfileStudentIdEl.disabled = disabled;
    if (loginProfilePhoneEl) loginProfilePhoneEl.disabled = disabled;
    if (loginProfileLineIdEl) loginProfileLineIdEl.disabled = disabled;
    if (loginProfileSaveBtnEl) loginProfileSaveBtnEl.disabled = disabled;
  }

  function resolveLoginProfileType(email, storedType = "student") {
    const normalized = (email || "").toString().trim().toLowerCase();
    if (window.sgcuSystemAdminAccess?.isAdmin(normalized)) return "admin";
    if (getLoginTemporaryAccess(normalized)) return "temporary";
    if (getStudentIdFromEmail(normalized)) return "student";
    if (/^[^@]+@chula\.ac\.th$/.test(normalized)) return "affairs";
    // Retired profile types never imply student status or grant access.
    if (["personal", "admin", "temporary"].includes(storedType)) return "temporary";
    return storedType === "affairs" ? "affairs" : "student";
  }

  function getLoginProfileType() {
    return resolveLoginProfileType(auth.currentUser?.email, currentUserProfileType);
  }

  function renderLoginProfileTypeSummary() {
    const display = document.getElementById("loginProfileTypeDisplay");
    if (!display) return;
    const profileType = getLoginProfileType();
    display.textContent = profileType === "student" && isAlumniChulaEmail(auth.currentUser?.email)
      ? "นิสิตเก่า"
      : { student: "นิสิต", affairs: "บุคลากร", temporary: "ผู้ใช้งานชั่วคราว", admin: "แอดมิน" }[profileType];
  }

  function applyLoginProfileTypeUI() {
    const temporaryAccess = getLoginTemporaryAccess();
    const profileType = getLoginProfileType();
    const isTemporary = profileType === "temporary";
    const isStudent = profileType === "student";
    const isAdmin = profileType === "admin";
    const title = document.getElementById("loginProfileTitle");
    if (title) title.textContent = isTemporary ? "ข้อมูลผู้ใช้งานชั่วคราว" : "ข้อมูลบัญชีผู้ใช้";
    const typeSection = document.getElementById("loginProfileTypeSection");
    if (typeSection) typeSection.hidden = isTemporary;
    const info = document.getElementById("loginProfileTemporaryInfo");
    if (info) info.hidden = !isTemporary || !temporaryAccess;
    const expiry = document.getElementById("loginProfileTemporaryExpiry");
    if (expiry) {
      const endsAt = temporaryAccess?.endsAt;
      const date = endsAt?.toDate ? endsAt.toDate() : new Date(endsAt?.seconds != null ? endsAt.seconds * 1000 : endsAt);
      expiry.textContent = isTemporary && temporaryAccess ? `คุณได้รับสิทธิ์เข้าใช้ถึง ${date.toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "long", timeStyle: "short" })} น. (เวลาไทย)` : "";
    }
    const organizationField = document.getElementById("loginProfileOrganizationField");
    if (organizationField) organizationField.hidden = !isTemporary;
    if (loginProfileOrganizationEl) loginProfileOrganizationEl.required = isTemporary;
    if (loginProfileStudentFieldsEl) {
      loginProfileStudentFieldsEl.style.display = isStudent || isAdmin ? "" : "none";
      loginProfileStudentFieldsEl.querySelector('.login-profile-academic-row')?.toggleAttribute('hidden', isAdmin);
      loginProfileStudentIdEl?.closest('.borrow-form-field')?.toggleAttribute('hidden', isAdmin);
    }
    if (loginProfileContactRowEl) {
      loginProfileContactRowEl.classList.toggle("is-affairs-contact", !isStudent && !isTemporary);
    }
    const phoneField = loginProfilePhoneEl?.closest('.borrow-form-field');
    const nicknameRow = loginProfileNicknameEl?.closest('.borrow-form-field')?.parentElement;
    if (phoneField && nicknameRow && loginProfileContactRowEl) {
      if (isAdmin) nicknameRow.append(phoneField);
      else loginProfileContactRowEl.prepend(phoneField);
    }
    if (loginProfileNicknameEl) loginProfileNicknameEl.required = isStudent || isAdmin;
    if (loginProfileStudentIdEl) {
      const emailStudentId = getStudentIdFromEmail(auth?.currentUser?.email);
      loginProfileStudentIdEl.required = isStudent;
      loginProfileStudentIdEl.readOnly = isStudent && !!emailStudentId;
      if (isStudent && emailStudentId) loginProfileStudentIdEl.value = emailStudentId;
      const display = document.getElementById("loginProfileStudentIdDisplay");
      if (display) {
        display.hidden = !loginProfileStudentIdEl.readOnly;
        display.textContent = loginProfileStudentIdEl.readOnly ? formatStudentId(emailStudentId) : "";
        loginProfileStudentIdEl.hidden = loginProfileStudentIdEl.readOnly;
      }
    }
    if (loginProfilePhoneEl) {
      if (isStudent || isTemporary || isAdmin) {
        loginProfilePhoneEl.required = true;
        loginProfilePhoneEl.type = "tel";
        loginProfilePhoneEl.pattern = "^0\\d{9}$";
        loginProfilePhoneEl.placeholder = "รูปแบบ: 0xxXXXxxxx";
      } else {
        loginProfilePhoneEl.required = false;
        loginProfilePhoneEl.type = "text";
        loginProfilePhoneEl.removeAttribute("pattern");
        loginProfilePhoneEl.placeholder = "เช่น เบอร์โทร / เบอร์โต๊ะสำนักงาน / LINE / Email";
      }
    }
    if (loginProfilePhoneLabelEl) {
      loginProfilePhoneLabelEl.textContent = isTemporary ? "เบอร์ติดต่อ *" : isStudent
        ? "เบอร์โทรติดต่อกลับ"
        : "ข้อมูลติดต่อกลับ";
    }
    if (loginProfileLineIdEl) {
      loginProfileLineIdEl.required = isStudent;
      loginProfileLineIdEl.placeholder = isTemporary ? "Line ID (ไม่บังคับ)" : isStudent ? "Line ID" : "ช่องทางอื่น (ถ้ามี)";
    }
    if (loginProfileLineIdLabelEl) {
      loginProfileLineIdLabelEl.textContent = isTemporary ? "Line ID (ไม่บังคับ)" : isStudent
        ? "Line ID"
        : "ข้อมูลติดต่อกลับ (อื่น ๆ)";
    }
    if (!isStudent) {
      if (loginProfileStudentIdWarningEl) loginProfileStudentIdWarningEl.hidden = true;
      if (loginProfileFacultyWarningEl) loginProfileFacultyWarningEl.hidden = true;
      if (loginProfileYearWarningEl) loginProfileYearWarningEl.hidden = true;
    } else {
      updateLoginProfileStudentMeta();
    }
    renderLoginProfileTypeSummary();
  }

  function deriveLoginProfileStudentMeta(rawStudentId, options = {}) {
    const studentId = (rawStudentId || "").toString().trim();
    const digits = studentId.replace(/\D/g, "");
    if (digits.length < 10) return { faculty: "", year: "" };

    const code = digits.slice(-2);
    const faculty = loginProfileFacultyMap[code] || "";
    const entryYearSuffix = digits.slice(0, 2);
    const entryYear = 2500 + Number(entryYearSuffix);
    const academicYearBE = Number(
      typeof getCurrentAcademicYearBE === "function"
        ? getCurrentAcademicYearBE()
        : (() => {
            const now = new Date();
            const yearCE = now.getFullYear();
            const month = now.getMonth() + 1;
            return (month >= 6 ? yearCE : yearCE - 1) + 543;
          })()
    );
    const yearLevel = Number.isFinite(entryYear) && Number.isFinite(academicYearBE)
      ? academicYearBE - entryYear + 1
      : NaN;
    const year = isAlumniChulaEmail(options.email || options.authEmail)
      ? "นิสิตเก่า"
      : Number.isFinite(yearLevel) && yearLevel >= 1 && yearLevel <= 8
      ? String(yearLevel)
      : "";
    return { faculty, year };
  }

  function normalizeLoginProfileAcademicFields(profile) {
    const sourceProfile = profile && typeof profile === "object" ? profile : {};
    const resolvedType = resolveLoginProfileType(sourceProfile.authEmail || sourceProfile.email, sourceProfile.profileType);
    const safeProfile = resolvedType === "temporary"
      ? { ...sourceProfile, profileType: "temporary", studentId: "", faculty: "", year: "", nickname: "" }
      : { ...sourceProfile, profileType: resolvedType };
    const profileType = (safeProfile.profileType || "student").toString().trim().toLowerCase();
    if (["affairs", "temporary", "admin"].includes(profileType)) return safeProfile;

    const studentId = getStudentIdFromEmail(safeProfile.authEmail || safeProfile.email) || (safeProfile.studentId || "").toString().trim();
    if (!studentId) return safeProfile;

    const derived = deriveLoginProfileStudentMeta(studentId, {
      email: safeProfile.authEmail || safeProfile.email || ""
    });
    return {
      ...safeProfile,
      studentId,
      faculty: derived.faculty || safeProfile.faculty || "",
      year: derived.year || safeProfile.year || ""
    };
  }

  function updateLoginProfileStudentMeta() {
    if (!loginProfileStudentIdEl || !loginProfileFacultyEl || !loginProfileYearEl) return;
    const emailStudentId = getStudentIdFromEmail(auth?.currentUser?.email);
    if (getLoginProfileType() === "student" && emailStudentId) loginProfileStudentIdEl.value = emailStudentId;
    const rawValue = loginProfileStudentIdEl.value || "";
    const digits = rawValue.replace(/\D/g, "");
    const hasNonDigits = rawValue.trim() !== "" && digits.length !== rawValue.replace(/\s/g, "").length;
    if (loginProfileStudentIdWarningEl) {
      if (hasNonDigits) {
        loginProfileStudentIdWarningEl.textContent = "กรุณากรอกตัวเลขเท่านั้น";
        loginProfileStudentIdWarningEl.hidden = false;
      } else {
        loginProfileStudentIdWarningEl.hidden = true;
      }
    }
    if (digits.length < 10) {
      loginProfileFacultyEl.value = "";
      loginProfileYearEl.value = "";
      if (loginProfileFacultyWarningEl) loginProfileFacultyWarningEl.hidden = true;
      if (loginProfileYearWarningEl) loginProfileYearWarningEl.hidden = true;
      return;
    }

    const derived = deriveLoginProfileStudentMeta(digits, {
      email: auth?.currentUser?.email || ""
    });
    const label = derived.faculty;
    loginProfileFacultyEl.value = label ? label : "";
    if (loginProfileFacultyWarningEl) loginProfileFacultyWarningEl.hidden = !!label;

    const isValidYearLevel = !!derived.year;
    loginProfileYearEl.value = derived.year || "";
    if (loginProfileYearWarningEl) loginProfileYearWarningEl.hidden = isValidYearLevel;
  }

  function clearLoginProfileFields() {
    currentUserProfileType = "student";
    if (loginProfileOrganizationEl) loginProfileOrganizationEl.value = "";
    setFirstLoginPromptVisible(false);
    if (loginProfileFirstNameEl) loginProfileFirstNameEl.value = "";
    if (loginProfileLastNameEl) loginProfileLastNameEl.value = "";
    if (loginProfileNicknameEl) loginProfileNicknameEl.value = "";
    if (loginProfileStudentIdEl) loginProfileStudentIdEl.value = "";
    if (loginProfilePhoneEl) loginProfilePhoneEl.value = "";
    if (loginProfileLineIdEl) loginProfileLineIdEl.value = "";
    if (loginProfileFacultyEl) loginProfileFacultyEl.value = "";
    if (loginProfileYearEl) loginProfileYearEl.value = "";
    if (loginProfileStudentIdWarningEl) loginProfileStudentIdWarningEl.hidden = true;
    if (loginProfileFacultyWarningEl) loginProfileFacultyWarningEl.hidden = true;
    if (loginProfileYearWarningEl) loginProfileYearWarningEl.hidden = true;
    applyLoginProfileTypeUI();
  }

  function applyLoginProfileToFields(profile, firebaseUser) {
    const authEmail = (firebaseUser?.email || profile?.authEmail || profile?.email || "").toString().trim().toLowerCase();
    const safeProfile = normalizeLoginProfileAcademicFields({
      ...(profile || {}),
      authEmail,
      email: normalizeAccountEmail(authEmail || profile?.email || "")
    });
    const resolvedType = resolveLoginProfileType(authEmail, safeProfile.profileType);
    currentUserProfileType = resolvedType;
    if (loginProfileOrganizationEl) loginProfileOrganizationEl.value = safeProfile.organization || "";

    const displayName = (firebaseUser?.displayName || "").toString().trim();
    const parts = displayName ? displayName.split(/\s+/) : [];
    const fallbackFirstName = parts[0] || "";
    const fallbackLastName = parts.length > 1 ? parts.slice(1).join(" ") : "";

    if (loginProfileFirstNameEl) {
      loginProfileFirstNameEl.value = (safeProfile.firstName || fallbackFirstName || "").toString();
    }
    if (loginProfileLastNameEl) {
      loginProfileLastNameEl.value = (safeProfile.lastName || fallbackLastName || "").toString();
    }
    if (loginProfileNicknameEl) {
      loginProfileNicknameEl.value = (safeProfile.nickname || "").toString();
    }
    if (loginProfileStudentIdEl) {
      const emailStudentId = getStudentIdFromEmail(authEmail);
      loginProfileStudentIdEl.value = formatStudentId(emailStudentId || safeProfile.studentId);
    }
    if (loginProfilePhoneEl) {
      loginProfilePhoneEl.value = (safeProfile.phone || "").toString();
    }
    if (loginProfileLineIdEl) {
      loginProfileLineIdEl.value = (safeProfile.lineId || "").toString();
    }
    applyLoginProfileTypeUI();
    updateLoginProfileStudentMeta();
    if (isUserAuthenticated) {
      applyStaffViewMode();
    }
  }

  function loadLoginProfileByUser(firebaseUser, options = {}) {
    const forceReload = !!options.forceReload;
    const forceRemote = !!options.forceRemote;
    const authEmail = (firebaseUser?.email || "").toString().trim().toLowerCase();
    const email = normalizeAccountEmail(authEmail);
    if (!authEmail || !email) {
      loginProfileLoadedForEmail = "";
      setLoginProfileStatus("");
      clearLoginProfileFields();
      publishLoginProfileState(firebaseUser, null, { isLoading: false });
      return;
    }
    // A cached temporary profile can load before its access grant. The type stays
    // temporary when verification finishes, but completeness must be checked again.
    const resolvedProfileType = resolveLoginProfileType(authEmail, currentUserProfileType);
    const hasTemporaryAccess = Boolean(getLoginTemporaryAccess(authEmail));
    if (!forceReload && !forceRemote && loginProfileLoadedForEmail === email &&
        currentUserProfileType === resolvedProfileType &&
        loginProfileLoadedWithTemporaryAccess === hasTemporaryAccess) {
      return;
    }

    const localProfiles = readLoginProfiles();
    // Keep saved fields intact while account grants are still loading. A
    // temporary classification must not erase an admin's cached nickname.
    const profile = {
      ...(localProfiles[email] || {}),
      authEmail,
      email
    };
    const hasLocalProfile = hasSavedLoginProfileData(profile);
    if (hasLocalProfile) {
      localProfiles[email] = {
        ...(localProfiles[email] || {}),
        ...profile,
        authEmail,
        email,
        accountEmail: email,
        updatedAt: localProfiles[email]?.updatedAt || Date.now()
      };
      writeLoginProfiles(localProfiles);
    }
    setFirstLoginPromptVisible(!hasLocalProfile);
    applyLoginProfileToFields(profile, firebaseUser);
    if (loginProfileLoadedForEmail !== email) setLoginProfileStatus("");
    publishLoginProfileState(firebaseUser, localProfiles[email] || profile, {
      isLoading: !isLoginProfileComplete(profile) && canUseRemoteProfileStore()
    });
    loginProfileLoadedForEmail = email;
    loginProfileLoadedWithTemporaryAccess = hasTemporaryAccess;
    if (forceReload) {
      setLoginProfileStatus("กำลังโหลดข้อมูลผู้ใช้…", "#6b7280", { kind: "loading", passive: true });
    }

    const currentSeq = ++loginProfileLoadSeq;
    void readRemoteLoginProfile(firebaseUser).then((remoteProfile) => {
      const currentEmail = normalizeAccountEmail(auth.currentUser?.email || "");
      if (currentSeq !== loginProfileLoadSeq || currentEmail !== email) return;
      if (!remoteProfile) {
        publishLoginProfileState(firebaseUser, localProfiles[email] || profile, { isLoading: false });
        return;
      }
      const normalizedRemoteProfile = {
        ...remoteProfile,
        authEmail,
        email,
        accountEmail: email
      };
      applyLoginProfileToFields(normalizedRemoteProfile, firebaseUser);
      setFirstLoginPromptVisible(!hasSavedLoginProfileData(normalizedRemoteProfile));
      const cached = readLoginProfiles();
      cached[email] = {
        ...(cached[email] || {}),
        ...normalizedRemoteProfile,
        authEmail,
        email,
        accountEmail: email,
        updatedAt: Date.now()
      };
      writeLoginProfiles(cached);
      publishLoginProfileState(firebaseUser, cached[email], { isLoading: false });
      window.dispatchEvent(new CustomEvent("sgcu:user-profile-updated", {
        detail: { email, authEmail, accountEmail: email, profile: cached[email] }
      }));
    }).catch(() => {
      const currentEmail = normalizeAccountEmail(auth.currentUser?.email || "");
      if (currentSeq !== loginProfileLoadSeq || currentEmail !== email) return;
      publishLoginProfileState(firebaseUser, localProfiles[email] || profile, { isLoading: false });
    });
  }

  async function saveLoginProfile(firebaseUser) {
    const authEmail = (firebaseUser?.email || "").toString().trim().toLowerCase();
    const email = normalizeAccountEmail(authEmail);
    if (!authEmail || !email) {
      setLoginProfileStatus("");
      return false;
    }

    const profileType = getLoginProfileType();
    currentUserProfileType = profileType;
    const isStudent = profileType === "student";
    if (profileType === "admin" && (!loginProfileNicknameEl?.reportValidity() || !loginProfilePhoneEl?.reportValidity())) return false;
    if (profileType === "temporary") {
      if (loginProfileOrganizationEl) loginProfileOrganizationEl.value = loginProfileOrganizationEl.value.trim();
      if (!loginProfileOrganizationEl?.reportValidity() || !loginProfilePhoneEl?.reportValidity()) return false;
    }

    if (
      loginProfileFirstNameEl &&
      !loginProfileFirstNameEl.reportValidity()
    ) return false;
    if (
      loginProfileLastNameEl &&
      !loginProfileLastNameEl.reportValidity()
    ) return false;
    if (isStudent) {
      if (
        loginProfileNicknameEl &&
        !loginProfileNicknameEl.reportValidity()
      ) return false;
      if (
        loginProfileStudentIdEl &&
        !loginProfileStudentIdEl.reportValidity()
      ) return false;
    }
    if (isStudent) {
      if (
        loginProfilePhoneEl &&
        !loginProfilePhoneEl.reportValidity()
      ) return false;
      if (
        loginProfileLineIdEl &&
        !loginProfileLineIdEl.reportValidity()
      ) return false;
    }

    updateLoginProfileStudentMeta();
    if (isStudent && (!loginProfileFacultyEl?.value || !loginProfileYearEl?.value)) {
      setLoginProfileStatus("กรุณาตรวจสอบเลขประจำตัวนิสิตเพื่อให้ระบบระบุคณะและชั้นปี", "#b91c1c");
      const invalidField = loginProfileStudentIdEl?.hidden ? document.getElementById("loginProfileStudentIdDisplay") : loginProfileStudentIdEl;
      if (invalidField) { invalidField.tabIndex = -1; invalidField.focus?.(); }
      return false;
    }

    const firstName = (loginProfileFirstNameEl?.value || "").toString().trim();
    const lastName = (loginProfileLastNameEl?.value || "").toString().trim();
    const nickname = (isStudent || profileType === "admin") ? (loginProfileNicknameEl?.value || "").toString().trim() : "";
    const studentId = isStudent ? normalizeStudentId(loginProfileStudentIdEl?.value) : "";
    const faculty = isStudent ? (loginProfileFacultyEl?.value || "").toString().trim() : "";
    const year = isStudent ? (loginProfileYearEl?.value || "").toString().trim() : "";
    const phone = (loginProfilePhoneEl?.value || "").toString().trim();
    const lineId = (loginProfileLineIdEl?.value || "").toString().trim();

    const profiles = readLoginProfiles();
    const existing = profiles[email] && typeof profiles[email] === "object" ? profiles[email] : {};
    profiles[email] = {
      ...existing,
      profileType,
      // Hidden admin fields retain their stored values. Omit absent fields so
      // the merged remote write cannot erase data that has not loaded locally.
      ...(profileType === "admin" ? {} : {
        organization: profileType === "temporary" ? (loginProfileOrganizationEl?.value || "").trim() : "",
        studentId,
        faculty,
        year
      }),
      authEmail,
      email,
      accountEmail: email,
      firstName,
      lastName,
      nickname,
      phone,
      lineId,
      updatedAt: Date.now()
    };
    writeLoginProfiles(profiles);
    setFirstLoginPromptVisible(false);
    applyStaffViewMode();
    publishLoginProfileState(firebaseUser, profiles[email], { isLoading: false });
    window.dispatchEvent(new CustomEvent("sgcu:user-profile-updated", {
      detail: { email, authEmail, accountEmail: email, profile: profiles[email] }
    }));
    if (loginProfileSaveBtnEl) loginProfileSaveBtnEl.disabled = true;
    const editsBeforeSave = document.getElementById("loginProfileStatus")?.editRevision;
    const remoteResult = await writeRemoteLoginProfile(firebaseUser, profiles[email]);
    if (loginProfileSaveBtnEl) loginProfileSaveBtnEl.disabled = false;
    if (normalizeAccountEmail(auth.currentUser?.email || "") !== email) return false;
    if (remoteResult.ok) {
      const currentStatus = document.getElementById("loginProfileStatus");
      if (currentStatus?.editRevision !== editsBeforeSave) {
        setLoginProfileStatus("มีการเปลี่ยนแปลงข้อมูล กดบันทึกเพื่ออัปเดต", "#6b7280", { kind: "dirty" });
        return true;
      }
      setLoginProfileStatus("บันทึกข้อมูลผู้ใช้เรียบร้อยแล้ว", "#047857", { kind: "success", autoHideMs: 4000 });
    } else {
      const code = remoteResult.code || "unknown";
      if (code === "permission-denied") {
        setLoginProfileStatus("บันทึกในเครื่องแล้ว แต่ Firebase ไม่มีสิทธิ์เขียน (permission-denied)", "#b45309");
      } else if (code === "unauthenticated") {
        setLoginProfileStatus("บันทึกในเครื่องแล้ว แต่ Firebase ต้องล็อกอินใหม่ก่อนบันทึก (unauthenticated)", "#b45309");
      } else {
        setLoginProfileStatus(`บันทึกในเครื่องแล้ว แต่บันทึก Firebase ไม่สำเร็จ (${code})`, "#b45309");
      }
    }
    return true;
  }

  function resolveSessionStart(user) {
    const uid = user?.uid || "";
    if (!uid) return null;

    const stored = readAuthSession();
    if (stored && stored.uid === uid) return stored.startedAt;

    const fallbackMs = new Date(user?.metadata?.lastSignInTime || "").getTime();
    const startedAt = Number.isFinite(fallbackMs) && fallbackMs > 0
      ? fallbackMs
      : Date.now();
    writeAuthSession(uid, startedAt);
    return startedAt;
  }

  function renderLoginAccountIdentity(user) {
    const avatar = document.getElementById("loginAccountAvatar");
    const email = document.getElementById("loginAccountEmail");
    if (email) {
      email.textContent = user?.email || "";
      email.hidden = !user?.email;
    }
    if (!avatar) return;
    avatar.hidden = !user;
    if (!user) {
      delete avatar.dataset.identity;
      avatar.replaceChildren();
      return;
    }
    const label = (user.displayName || user.email || "?").trim();
    const initial = Array.from(label)[0]?.toLocaleUpperCase() || "?";
    const photoURLs = [...new Set([
      user.providerData?.find(provider => provider.providerId === "google.com")?.photoURL,
      user.photoURL
    ].filter(value => {
      try { return new URL(value).protocol === "https:"; }
      catch { return false; }
    }))];
    const identity = JSON.stringify([user.uid, user.email, initial, photoURLs]);
    // Approval/profile listeners refresh this view repeatedly; retain the same request.
    if (avatar.dataset.identity === identity) return;
    avatar.dataset.identity = identity;
    avatar.textContent = initial;
    function loadPhoto(index) {
      if (avatar.dataset.identity !== identity) return;
      if (index >= photoURLs.length) {
        avatar.textContent = initial;
        return;
      }
      const photo = document.createElement("img");
      photo.alt = "";
      photo.referrerPolicy = "no-referrer";
      photo.addEventListener("error", () => {
        if (photo.parentNode === avatar) loadPhoto(index + 1);
      }, { once: true });
      avatar.replaceChildren(photo);
      photo.src = photoURLs[index];
    }
    loadPhoto(0);
  }

  function refreshAuthDisplay(firebaseUser) {
    const hasFirebase = !!firebaseUser;
    staffAuthUser = hasFirebase ? getStaffProfileByEmail(firebaseUser.email) : null;
    if (hasFirebase) {
      void hydrateStaffProfileFromRemote(firebaseUser.email);
    }
    if (!staffAuthUser) {
      staffViewMode = "normal";
    }
    const hasStaff = !!staffAuthUser;
    window.sgcuCurrentUserHasStaffAccess = hasStaff;
    const isAuth = hasFirebase;
    isUserAuthenticated = isAuth;
    const staffLabel = hasStaff
      ? [staffAuthUser.email, staffAuthUser.position].filter(Boolean).join(" ")
      : "";
    const nameText = hasFirebase
      ? `สวัสดี, ${firebaseUser.displayName || firebaseUser.email || ""}`
      : hasStaff
        ? `Staff : ${staffLabel}${staffAuthUser.nick ? ` (${staffAuthUser.nick})` : ""}`
        : "";

    if (userInfoEl) {
      const accountName = firebaseUser?.displayName || firebaseUser?.email || "บัญชีของฉัน";
      userInfoEl.textContent = isAuth ? accountName : "เข้าสู่ระบบ";
      const accountLink = userInfoEl.closest(".mobile-account-link");
      if (accountLink) {
        accountLink.setAttribute("aria-label", isAuth ? `บัญชีของ ${accountName}` : "เข้าสู่ระบบ");
        accountLink.title = isAuth ? accountName : "เข้าสู่ระบบ";
        accountLink.classList.toggle("is-authenticated", isAuth);
        const photoURL = [
          firebaseUser?.providerData?.find(provider => provider.providerId === "google.com")?.photoURL,
          firebaseUser?.photoURL
        ].find(value => {
          try { return new URL(value).protocol === "https:"; }
          catch { return false; }
        }) || "";
        if (accountLink.dataset.photoUrl !== photoURL) {
          accountLink.dataset.photoUrl = photoURL;
          accountLink.querySelector(".mobile-account-avatar")?.remove();
          if (photoURL) {
            const photo = document.createElement("img");
            photo.className = "mobile-account-avatar";
            photo.alt = "";
            photo.referrerPolicy = "no-referrer";
            photo.addEventListener("error", () => photo.remove(), { once: true });
            photo.src = photoURL;
            accountLink.appendChild(photo);
          }
        }
      }
    }
    if (logoutBtnEl) logoutBtnEl.style.display = isAuth ? "inline-block" : "none";
    if (mobileLogoutBtnEl) mobileLogoutBtnEl.style.display = isAuth ? "block" : "none";
    if (loginPageStatusEl) loginPageStatusEl.textContent = nameText;
    renderLoginAccountIdentity(firebaseUser);
    if (loginPageGoogleBtnEl) {
      loginPageGoogleBtnEl.style.display = isAuth ? "none" : "inline-block";
    }
    if (loginPageLogoutBtnEl) {
      loginPageLogoutBtnEl.style.display = isAuth ? "inline-block" : "none";
    }
    if (loginHelpApplyBtnEl) {
      loginHelpApplyBtnEl.hidden = !isAuth;
    }
    if (budgetRepresentativeApplyBtnEl) {
      budgetRepresentativeApplyBtnEl.hidden = !isAuth;
    }
    if (loginProfileCardEl) {
      loginProfileCardEl.hidden = !isAuth;
    }
    if (loginHeroEl) {
      loginHeroEl.classList.toggle("is-authenticated", isAuth);
    }
    if (loginHeroContentEl) {
      loginHeroContentEl.hidden = isAuth;
    }
    setLoginProfileEnabled(isAuth);
    loadLoginProfileByUser(firebaseUser);
    if (!isAuth) {
      setFirstLoginPromptVisible(false);
      setLoginProfileStatus("");
      publishLoginProfileState(null, null, { isLoading: false });
    }
    applyStaffViewMode();
    toggleProjectStatusAccess(isAuth, "public");
    toggleProjectStatusAccess(isAuth, "staff");

    // เปลี่ยนหน้าเฉพาะเมื่อหน้าปัจจุบันไม่สามารถมองเห็นได้
    const preferredPage = getPreferredPageForState(isAuth);
    const currentPage = getCurrentPageFromHash();
    if (!isNavPageVisible(currentPage) && window.__sgcuStaffApplicationFlowActive !== true) {
      goToFirstVisibleNavPageWithPreference(preferredPage);
    }
    window.dispatchEvent(
      new CustomEvent("sgcu:staff-auth-updated", {
        detail: {
          isAuthenticated: isAuth,
          hasStaff,
          allProjectWork: hasStaff && (window.sgcuSystemAdminAccess?.isAdmin(firebaseUser?.email) || managesAllProjectWork(staffAuthUser)),
          isHeadStaff: hasStaff && isHeadStaffProfile(staffAuthUser),
          email: (firebaseUser?.email || "").toString().trim().toLowerCase(),
          allowedPages: hasStaff ? Array.from(getAllowedStaffPagesByProfile(staffAuthUser)) : []
        }
      })
    );
  }

  window.addEventListener('sgcu:system-admin-updated', () => {
    refreshAuthDisplay(auth.currentUser);
  });
  onAuthStateChanged(auth, (user) => {
    if (user && !isAllowedAuthEmail(user.email)) {
      isAllowedAuthEmailAsync(user.email).then((allowed) => {
        if (auth.currentUser?.uid !== user.uid) return;
        if (allowed) {
          const startedAt = resolveSessionStart(user);
          if (startedAt && Date.now() - startedAt >= sessionMaxAgeMs) {
            clearAuthSession();
            signOut(auth).catch((err) => {
              console.error("auto logout error (session expired) - app.sorting-auth.js:2463", err);
            });
            refreshAuthDisplay(null);
            window.dispatchEvent(
              new CustomEvent("sgcu:auth-state", {
                detail: { isAuthenticated: false }
              })
            );
            return;
          }
          watchCurrentStaffApproval(user || null);
          watchCurrentRepresentativeApproval(user || null);
          refreshAuthDisplay(user);
          window.dispatchEvent(
            new CustomEvent("sgcu:auth-state", {
              detail: { isAuthenticated: true, uid: (user?.uid || "").toString(), email: (user?.email || "").toString().trim().toLowerCase() }
            })
          );
          return;
        }
        const message = getAuthEmailRequirementMessage(user.email);
        clearAuthSession();
        signOut(auth).catch((err) => {
          console.error("auto logout error (email domain not allowed) - app.sorting-auth.js:2486", err);
        });
        refreshAuthDisplay(null);
        if (loginPageStatusEl) {
          loginPageStatusEl.textContent = message;
        }
        window.dispatchEvent(
          new CustomEvent("sgcu:auth-state", {
            detail: { isAuthenticated: false }
          })
        );
      });
      return;
    }
    watchCurrentStaffApproval(user || null);
    watchCurrentRepresentativeApproval(user || null);
    if (user) {
      const startedAt = resolveSessionStart(user);
      if (startedAt && Date.now() - startedAt >= sessionMaxAgeMs) {
        clearAuthSession();
        signOut(auth).catch((err) => {
          console.error("auto logout error (session expired) - app.sorting-auth.js:2507", err);
        });
        refreshAuthDisplay(null);
        window.dispatchEvent(
          new CustomEvent("sgcu:auth-state", {
            detail: { isAuthenticated: false }
          })
        );
        return;
      }
    } else {
      clearAuthSession();
      resetCurrentStaffApprovalWatcher();
      resetCurrentRepresentativeApprovalWatcher();
    }
    refreshAuthDisplay(user);
    window.dispatchEvent(
      new CustomEvent("sgcu:auth-state", {
        detail: { isAuthenticated: !!user, uid: (user?.uid || "").toString(), email: (user?.email || "").toString().trim().toLowerCase() }
      })
    );
  });

  let accessRequestVerifiedUser = null;
  function handleGoogleLogin() {
    accessRequestVerifiedUser = null;
    function getAuthErrorMessage(err) {
      const code = err?.code || "";
      const host = window.location.host;
      const protocol = window.location.protocol;
      const currentOrigin = window.location.origin;

      if (code === "auth/unauthorized-domain") {
        return [
          "ล็อกอินไม่สำเร็จ: โดเมนนี้ยังไม่ได้รับอนุญาตใน Firebase",
          `โดเมนปัจจุบัน: ${host}`,
          "ให้เพิ่มโดเมนนี้ใน Firebase Console > Authentication > Settings > Authorized domains"
        ].join("\n");
      }

      if (code === "auth/email-domain-not-allowed") {
        return err?.message || getAuthEmailRequirementMessage();
      }

      if (protocol !== "https:" && host !== "localhost") {
        return [
          "ล็อกอินไม่สำเร็จ: หน้าเว็บไม่ได้เปิดผ่าน HTTPS",
          `ต้นทางปัจจุบัน: ${currentOrigin}`,
          "Google/Firebase Sign-in บนโดเมนจริงควรใช้ HTTPS"
        ].join("\n");
      }

      return `ล็อกอินไม่สำเร็จ (${code || "unknown"}): ${err?.message || err}`;
    }

    function closeAuthAlert() {
      if (authAlertModalEl && typeof closeDialog === "function") {
        closeDialog(authAlertModalEl);
      } else if (authAlertModalEl) {
        authAlertModalEl.classList.remove("show");
        authAlertModalEl.setAttribute("aria-hidden", "true");
      }
    }

    function showAuthAlert(message, suggestAccess = false) {
      const safeMessage = (message || "ไม่สามารถเข้าสู่ระบบได้ กรุณาลองอีกครั้ง").toString();
      if (!authAlertModalEl || !authAlertMessageEl) {
        alert(safeMessage);
        return;
      }
      authAlertMessageEl.textContent = safeMessage;
      const requestAccess = document.getElementById("authAlertRequestAccess");
      if (requestAccess) requestAccess.hidden = !suggestAccess;
      authAlertCloseEl?.classList.toggle("btn-primary", !suggestAccess);
      authAlertCloseEl?.classList.toggle("btn-ghost", suggestAccess);
      if (typeof openDialog === "function") {
        openDialog(authAlertModalEl, { focusSelector: "#authAlertClose" });
      } else {
        authAlertModalEl.classList.add("show");
        authAlertModalEl.setAttribute("aria-hidden", "false");
      }
    }

    if (authAlertCloseEl && !authAlertCloseEl.dataset.authAlertBound) {
      authAlertCloseEl.dataset.authAlertBound = "true";
      authAlertCloseEl.addEventListener("click", closeAuthAlert);
    }
    if (authAlertModalEl && !authAlertModalEl.dataset.authAlertBound) {
      authAlertModalEl.dataset.authAlertBound = "true";
      authAlertModalEl.addEventListener("click", (event) => {
        if (event.target === authAlertModalEl || event.target.closest("#authAlertDismiss")) closeAuthAlert();
      });
    }

    const requestAccess = document.getElementById("authAlertRequestAccess");
    if (requestAccess && !requestAccess.dataset.authAlertBound) {
      requestAccess.dataset.authAlertBound = "true";
      requestAccess.addEventListener("click", () => {
        closeAuthAlert();
        window.location.hash = "login";
        document.getElementById("authAccessOpen")?.click();
        if (accessRequestVerifiedUser) {
          window.dispatchEvent(new CustomEvent("sgcu:request-access-with-user", { detail: { user: accessRequestVerifiedUser } }));
          accessRequestVerifiedUser = null;
        }
      });
    }

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({
      prompt: "select_account"
    });

    const startPopupSignIn = () => signInWithPopup(auth, provider);
    const signInPromise = auth.currentUser
      ? signOut(auth).catch((err) => {
          console.warn("pre-login sign out failed - app.sorting-auth.js", err);
        }).then(startPopupSignIn)
      : startPopupSignIn();

    signInPromise
      .then(async (credential) => {
        const user = credential?.user || auth.currentUser;
        const allowed = await isAllowedAuthEmailAsync(user?.email);
        if (!allowed) {
          await signOut(auth).catch((err) => {
            console.error("logout error (email domain not allowed) - app.sorting-auth.js:2601", err);
          });
          accessRequestVerifiedUser = user?.emailVerified ? user : null;
          const err = new Error(getAuthEmailRequirementMessage(user?.email));
          err.code = "auth/email-domain-not-allowed";
          throw err;
        }
      })
      .catch((err) => {
        const suggestAccess = err?.code === "auth/email-domain-not-allowed";
        const message = suggestAccess
          ? `${getAuthErrorMessage(err)}\n\nหากต้องการเข้าใช้งาน สามารถกด “ขอสิทธิ์เข้าใช้งาน” เพื่อส่งคำร้องให้ฝ่ายเหรัญญิกพิจารณา`
          : getAuthErrorMessage(err);
        showAuthAlert(message, suggestAccess);
      });
  }

  if (loginBtnEl) {
    loginBtnEl.addEventListener("click", handleGoogleLogin);
  }
  if (loginPageGoogleBtnEl) {
    loginPageGoogleBtnEl.addEventListener("click", handleGoogleLogin);
  }
  if (loginProfileSaveBtnEl) {
    loginProfileSaveBtnEl.addEventListener("click", () => {
      void saveLoginProfile(auth.currentUser);
    });
  }
  [loginProfileFirstNameEl, loginProfileLastNameEl, loginProfileNicknameEl, loginProfilePhoneEl, loginProfileLineIdEl, loginProfileOrganizationEl].forEach((input) => {
    if (!input) return;
    input.addEventListener("input", () => {
      if (auth.currentUser) {
        markLoginProfileDirty();
      }
    });
  });
  if (loginProfileStudentIdEl) {
    loginProfileStudentIdEl.addEventListener("input", () => {
      updateLoginProfileStudentMeta();
      if (auth.currentUser) {
        markLoginProfileDirty();
      }
    });
    loginProfileStudentIdEl.addEventListener("blur", updateLoginProfileStudentMeta);
    updateLoginProfileStudentMeta();
  }
  applyLoginProfileTypeUI();
  let logoutInProgress = false;
  async function handleLogout() {
    if (logoutInProgress) return;
    logoutInProgress = true;
    const logoutStatus = document.getElementById("loginLogoutStatus");
    if (logoutStatus) logoutStatus.textContent = "";
    const buttons = [logoutBtnEl, loginPageLogoutBtnEl, mobileLogoutBtnEl].filter(Boolean);
    buttons.forEach(button => { button.disabled = true; });
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const outgoing = document.querySelector(".page-view.active .page");
    let exitAnimation;
    try {
      if (!reduceMotion && outgoing?.animate) {
        exitAnimation = outgoing.animate(
          [{ opacity: 1, transform: "translateY(0)" }, { opacity: 0, transform: "translateY(4px)" }],
          { duration: 120, easing: "ease-in", fill: "forwards" }
        );
        await exitAnimation.finished.catch(() => {});
      }
      await signOut(auth);
      staffAuthUser = null;
      staffViewMode = "normal";
      clearAuthSession();
      loginProfileLoadedForEmail = "";
      refreshAuthDisplay(null);
      setLoginProfileStatus("");

      const hamburger = document.getElementById("hamburgerBtn");
      const mobileMenu = document.getElementById("mobileMenu");
      if (hamburger && mobileMenu) {
        if (typeof setMobileMenuState === "function") {
          setMobileMenuState(mobileMenu, hamburger, false);
        } else {
          mobileMenu.classList.remove("show");
          mobileMenu.setAttribute("aria-hidden", "true");
          hamburger.setAttribute("aria-expanded", "false");
        }
      }
      exitAnimation?.cancel();
      if (!reduceMotion) {
        document.querySelector(".page-view.active .page")?.animate?.(
          [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "translateY(0)" }],
          { duration: 220, easing: "ease-out" }
        );
      }
    } catch (err) {
      console.error("logout error - app.sorting-auth.js", err);
      if (logoutStatus) logoutStatus.textContent = "ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง";
    } finally {
      exitAnimation?.cancel();
      buttons.forEach(button => { button.disabled = false; });
      logoutInProgress = false;
    }
  }

  if (logoutBtnEl) {
    logoutBtnEl.addEventListener("click", handleLogout);
  }
  if (loginPageLogoutBtnEl) {
    loginPageLogoutBtnEl.addEventListener("click", handleLogout);
  }
  if (mobileLogoutBtnEl) {
    mobileLogoutBtnEl.addEventListener("click", handleLogout);
  }

  function initLoginNotificationControls() {
    const enableBtn = document.getElementById("loginNotificationEnableBtn");
    const summaryEl = document.getElementById("loginNotificationSummary");
    if (!enableBtn || !summaryEl) return;

    const renderNotificationState = async () => {
      const isSupported = typeof window !== "undefined" && typeof window.Notification !== "undefined";
      const permission = isSupported ? Notification.permission : "unsupported";
      const state = window.sgcuWebPush?.getClientState
        ? await window.sgcuWebPush.getClientState().catch(() => null)
        : null;
      const permissionText = permission === "granted"
        ? "อนุญาตแล้ว"
        : permission === "denied"
          ? "ถูกบล็อก"
          : isSupported ? "ยังไม่อนุญาต" : "ไม่รองรับ";
      const subscriptionText = state?.subscribed ? " • เชื่อมต่ออุปกรณ์แล้ว" : "";
      summaryEl.textContent = `การแจ้งเตือน: ${permissionText}${subscriptionText}`;
      summaryEl.style.color = permission === "denied" ? "#b91c1c" : "";

      if (!isSupported) {
        enableBtn.disabled = true;
        enableBtn.textContent = "อุปกรณ์ไม่รองรับแจ้งเตือน";
      } else if (permission === "granted") {
        enableBtn.disabled = !!state?.subscribed;
        enableBtn.textContent = state?.subscribed ? "เชื่อมต่อ Push แล้ว" : "เชื่อมต่ออุปกรณ์นี้";
      } else if (permission === "denied") {
        enableBtn.disabled = true;
        enableBtn.textContent = "แจ้งเตือนถูกบล็อก";
      } else {
        enableBtn.disabled = false;
        enableBtn.textContent = "อนุญาตแจ้งเตือน";
      }
    };

    enableBtn.addEventListener("click", async () => {
      if (typeof window === "undefined" || typeof window.Notification === "undefined") {
        renderNotificationState();
        return;
      }
      enableBtn.disabled = true;
      try {
        await window.sgcuWebPush?.subscribePush({
          userAgent: navigator.userAgent,
          platform: navigator.platform || "",
          label: "login-settings"
        });
        summaryEl.textContent = "เชื่อมต่อ Push Notification สำเร็จ";
        summaryEl.style.color = "#047857";
      } catch (error) {
        summaryEl.textContent = `เชื่อมต่อไม่สำเร็จ: ${error?.message || "unknown-error"}`;
        summaryEl.style.color = "#b91c1c";
      } finally {
        await renderNotificationState();
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      void renderNotificationState();
    });
    void renderNotificationState();
  }

  initLoginNotificationControls();
  watchStaffPositionAccessCatalog();
  refreshAuthDisplayFn = refreshAuthDisplay;
}
