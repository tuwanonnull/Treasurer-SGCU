/* Project Status UI: filters, summary cards, tables, dashboard KPIs */
function compareOrgFilterByCodeThenName(a, b) {
  const codeA = (a?.code || "").toString().trim();
  const codeB = (b?.code || "").toString().trim();
  if (codeA && codeB) {
    const codeCompare = codeA.localeCompare(codeB, "th", { numeric: true });
    if (codeCompare) return codeCompare;
  } else if (codeA || codeB) {
    return codeA ? -1 : 1;
  }
  return (a?.name || "").toString().localeCompare((b?.name || "").toString(), "th");
}

function normalizeProjectAcademicYearText(value) {
  const text = (value || "").toString().trim();
  const num = Number(text);
  if (!Number.isInteger(num) || num <= 0) return "";
  return num < 100 ? String(2500 + num) : String(num);
}

function getProjectSelectedAcademicYear() {
  const selected = yearSelect ? (yearSelect.value || "").toString().trim() : "";
  return selected && selected !== "all" ? normalizeProjectAcademicYearText(selected) : "";
}

function normalizeProjectYearMap(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.entries(value).reduce((acc, [year, text]) => {
    const normalizedYear = normalizeProjectAcademicYearText(year);
    const normalizedText = (text || "").toString().trim();
    if (/^\d{4}$/.test(normalizedYear) && normalizedText) acc[normalizedYear] = normalizedText;
    return acc;
  }, {});
}

function getProjectYearValue(map = {}, academicYear = getProjectSelectedAcademicYear()) {
  const year = Number(normalizeProjectAcademicYearText(academicYear));
  if (!Number.isFinite(year)) return "";
  const normalized = normalizeProjectYearMap(map);
  if (normalized[String(year)]) return normalized[String(year)];
  const previousYear = Object.keys(normalized)
    .map((key) => Number(key))
    .filter((itemYear) => Number.isFinite(itemYear) && itemYear < year)
    .sort((a, b) => b - a)[0];
  return previousYear ? normalized[String(previousYear)] || "" : "";
}

function getProjectOrgFilterAcademicYear(item = {}) {
  return normalizeProjectAcademicYearText(item?.academicYear || item?.year || item?.catalogAcademicYear);
}

function getProjectOrgFilterBaseId(item = {}) {
  return (item?.baseOrganizationId || item?.baseOrgId || item?.rootOrganizationId || item?.legacyOrganizationId || item?.id || "").toString().trim();
}

function getProjectOrgFilterDisplayName(item = {}, academicYear = getProjectSelectedAcademicYear()) {
  const itemYear = getProjectOrgFilterAcademicYear(item);
  const rawName = (item?.name || item?.organizationName || item?.orgName || "").toString().trim();
  if (itemYear) return rawName;
  const nameByAcademicYear = normalizeProjectYearMap(item?.nameByAcademicYear || item?.organizationNameByAcademicYear || item?.orgNameByAcademicYear);
  return Object.keys(nameByAcademicYear).length ? getProjectYearValue(nameByAcademicYear, academicYear) : rawName;
}

function getProjectOrgFilterDisplayCode(item = {}, academicYear = getProjectSelectedAcademicYear()) {
  const itemYear = getProjectOrgFilterAcademicYear(item);
  const rawCode = (item?.code || item?.orgCode || "").toString().trim().toUpperCase();
  if (itemYear) return rawCode;
  const codeByAcademicYear = normalizeProjectYearMap(item?.codeByAcademicYear || item?.orgCodeByAcademicYear);
  return Object.keys(codeByAcademicYear).length ? getProjectYearValue(codeByAcademicYear, academicYear).toUpperCase() : rawCode;
}

function getProjectOrgFiltersForYear(academicYear = getProjectSelectedAcademicYear()) {
  const rows = Array.isArray(orgFilters) ? orgFilters : [];
  const year = normalizeProjectAcademicYearText(academicYear);
  const filtered = rows
    .filter((item) => {
      const itemYear = getProjectOrgFilterAcademicYear(item);
      return !year || !itemYear || itemYear === year;
    })
    .map((item) => ({
      ...item,
      name: getProjectOrgFilterDisplayName(item, year),
      code: getProjectOrgFilterDisplayCode(item, year)
    }))
    .filter((item) => (item.group || "").toString().trim() && (item.name || "").toString().trim());

  return filtered.reduce((acc, item) => {
    const key = getProjectOrgFilterBaseId(item) || `${item.group}||${item.name}`.toLowerCase();
    const existingIndex = acc.findIndex((existing) =>
      (getProjectOrgFilterBaseId(existing) || `${existing.group}||${existing.name}`.toLowerCase()) === key
    );
    if (existingIndex < 0) {
      acc.push(item);
    } else if (getProjectOrgFilterAcademicYear(item) && !getProjectOrgFilterAcademicYear(acc[existingIndex])) {
      acc[existingIndex] = item;
    }
    return acc;
  }, []);
}

function initOrgTypeOptions() {
  if (!orgTypeSelect) return;  // ✅ กัน null

  const currentValue = orgTypeSelect.value || "all";
  while (orgTypeSelect.options.length > 1) {
    orgTypeSelect.remove(1);
  }
  const yearOrgFilters = getProjectOrgFiltersForYear();
  const groups = yearOrgFilters.length
    ? Array.from(new Set(yearOrgFilters.map((o) => o.group).filter(Boolean)))
    : Array.from(new Set(projects.map((p) => p.orgGroup).filter(Boolean)));
  groups.sort((a, b) => b.localeCompare(a, "th"));
  groups.forEach((g) => {
    const opt = document.createElement("option");
    opt.value = g;
    opt.textContent = g;
    orgTypeSelect.appendChild(opt);
  });
  orgTypeSelect.value = Array.from(orgTypeSelect.options).some((option) => option.value === currentValue)
    ? currentValue
    : "all";
}

function initOrgOptions() {
  if (!orgSelect || !orgTypeSelect) return;  // ✅ กัน null

  const currentValue = orgSelect.value || "all";
  while (orgSelect.options.length > 1) {
    orgSelect.remove(1);
  }
  const selectedGroup = orgTypeSelect.value;
  const yearOrgFilters = getProjectOrgFiltersForYear();
  const sourceList = yearOrgFilters.length
    ? yearOrgFilters.filter((o) => (selectedGroup === "all" ? true : o.group === selectedGroup))
    : projects.filter((p) => (selectedGroup === "all" ? true : p.orgGroup === selectedGroup));
  const orgNames = yearOrgFilters.length
    ? sourceList
      .slice()
      .sort(compareOrgFilterByCodeThenName)
      .map((item) => (item.name || "").toString().trim())
      .filter((name, index, list) => name && list.indexOf(name) === index)
    : Array.from(
      new Set(
        sourceList
          .map((item) => item.orgName)
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b, "th"));
  orgNames.forEach((name) => {
    const opt = document.createElement("option");
    opt.value = name;
    opt.textContent = name;
    orgSelect.appendChild(opt);
  });
  orgSelect.value = Array.from(orgSelect.options).some((option) => option.value === currentValue)
    ? currentValue
    : "all";
}

const ADVANCE_NOT_BORROWED_STATUSES = new Set([
  "",
  "-",
  "สำรองจ่ายก่อน",
  "ยกเลิก",
  "ไม่อนุมัติ / อนุมัติไม่ทันวันจัดกิจกรรม",
  "ยังไม่เริ่มดำเนินการ"
]);

function hasAdvanceBorrow(project) {
  if (!project || typeof project !== "object") return false;
  const status = (project.advanceStatus || "").toString().trim();
  const normalizedStatus = status.toLowerCase();
  if (
    normalizedStatus &&
    !ADVANCE_NOT_BORROWED_STATUSES.has(status) &&
    !normalizedStatus.includes("ไม่ยืม")
  ) {
    return true;
  }
  return false;
}

function syncProjectComparisonOptions() {
  const container = document.getElementById("projectCompareOrgsStaff");
  const level = getStaffProjectTrackingFilters().level;
  const select = document.getElementById(level === "orgGroup" ? "orgTypeSelectStaff" : "orgSelectStaff");
  if (!container || !select) return;
  const selected = new Set(getStaffProjectTrackingFilters().orgs);
  const names = Array.from(select.options).filter((opt) => opt.value !== "all").map((opt) => opt.value);
  const signature = JSON.stringify([level, names]);
  if (container.dataset.options !== signature) {
    container.replaceChildren();
    names.forEach((name) => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = name;
      input.checked = selected.has(name);
      label.append(input, document.createTextNode(name));
      container.appendChild(label);
    });
    container.dataset.options = signature;
  }
  const hasSelection = getStaffProjectTrackingFilters().orgs.length > 0;
  const groupSelect = document.getElementById("orgTypeSelectStaff");
  const orgSelect = document.getElementById("orgSelectStaff");
  groupSelect.disabled = level === "orgGroup" && hasSelection;
  orgSelect.disabled = hasSelection;
  if (groupSelect.disabled) groupSelect.value = "all";
  if (orgSelect.disabled) orgSelect.value = "all";
  filterProjectComparisonOptions();
}

function filterProjectComparisonOptions() {
  const query = (document.getElementById("projectCompareSearchStaff")?.value || "").trim().toLocaleLowerCase("th");
  const labels = Array.from(document.querySelectorAll("#projectCompareOrgsStaff label"));
  labels.forEach((label) => { label.hidden = !label.textContent.toLocaleLowerCase("th").includes(query); });
  const empty = document.getElementById("projectCompareEmptyStaff");
  if (empty) empty.hidden = labels.some((label) => !label.hidden);
}

function updateProjectFilterPresentation() {
  const filters = getStaffProjectTrackingFilters();
  const count = document.getElementById("projectCompareCountStaff");
  const unit = filters.level === "orgGroup" ? "องค์กร" : "ฝ่าย";
  if (count) {
    count.textContent = `${filters.orgs.length} ${unit}`;
    count.hidden = !filters.orgs.length;
  }
  const clear = document.getElementById("projectCompareClearStaff");
  if (clear) clear.disabled = !filters.orgs.length;
  const invalid = Boolean(filters.monthFrom && filters.monthTo && filters.monthFrom > filters.monthTo);
  const error = document.getElementById("projectMonthErrorStaff");
  if (error) error.hidden = !invalid;
  ["projectMonthFromStaff", "projectMonthToStaff"].forEach((id) => {
    document.getElementById(id)?.setAttribute("aria-invalid", String(invalid));
  });
  const chips = document.getElementById("projectActiveFiltersStaff");
  if (!chips) return;
  chips.replaceChildren();
  const addChip = (label, clear) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "project-filter-chip";
    button.textContent = `${label} ×`;
    button.setAttribute("aria-label", `ล้าง ${label}`);
    button.addEventListener("click", () => { clear(); refreshProjectStatus("staff"); });
    chips.appendChild(button);
  };
  ["orgTypeSelectStaff", "orgSelectStaff", "projectScopeStaff", "projectStatusFilterStaff", "projectAdvanceFilterStaff"].forEach((id) => {
    const el = document.getElementById(id);
    if (el && el.value !== "all") addChip(el.selectedOptions[0].textContent, () => { el.value = "all"; });
  });
  const monthLabel = (value) => {
    if (!value) return "";
    const [year, month] = value.split("-").map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString("th-TH", { month: "short", year: "numeric" });
  };
  if (filters.monthFrom || filters.monthTo) addChip(`${monthLabel(filters.monthFrom) || "เริ่มต้น"} – ${monthLabel(filters.monthTo) || "เป็นต้นไป"}`, () => {
    document.getElementById("projectMonthFromStaff").value = "";
    document.getElementById("projectMonthToStaff").value = "";
  });
  filters.orgs.forEach((name) => addChip(name, () => {
    document.querySelectorAll("#projectCompareOrgsStaff input").forEach((el) => { if (el.value === name) el.checked = false; });
  }));
  chips.hidden = !chips.childElementCount;
}

function getDueClosureProjects(filtered, today = new Date()) {
  return filtered.filter((project) => {
    if ((project.statusMain || "").trim() === "ยกเลิกโครงการ" ||
        isProjectTerminalWithoutClosure(project)) return false;
    const workDate = project.lastWorkDateObj || parseProjectDate(project.lastWorkDate);
    return Boolean(workDate && workDate <= today);
  });
}

function updateDashboardClosureCaption() {
  const caption = document.getElementById("dashboardClosureCaptionStaff");
  if (!caption) return;
  caption.textContent = `${Number(caption.dataset.count || 0).toLocaleString("th-TH")} โครงการตามตัวกรอง`;
}

function animateDashboardChartPanel(panel) {
  if (!panel || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  panel.getAnimations?.().forEach((animation) => animation.cancel());
  panel.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
}

function initDashboardClosureToggle() {
  const root = document.querySelector('.page-view[data-page="dashboard-staff"]');
  if (!root || root.dataset.dashboardClosureToggleReady === "true") return;
  const buttons = Array.from(root.querySelectorAll("[data-dashboard-closure-view]"));
  const panels = Array.from(root.querySelectorAll("[data-dashboard-closure-panel]"));
  if (!buttons.length || !panels.length) return;
  const setView = (view) => {
    if (root.dataset.dashboardClosureView === view) return;
    root.dataset.dashboardClosureView = view;
    buttons.forEach((button) => {
      const active = button.dataset.dashboardClosureView === view;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
    });
    panels.forEach((panel) => { panel.hidden = panel.dataset.dashboardClosurePanel !== view; });
    document.getElementById("projectOrgClosureChartStaff")?.hideClosureDetails?.();
    updateDashboardClosureCaption();
    window.requestAnimationFrame(() => {
      if (root.dataset.dashboardClosureView !== view) return;
      if (typeof syncDashboardComparisonHeights === "function") syncDashboardComparisonHeights();
      if (view === "monthly") {
        const chart = projectStatusContexts.staff?.trendLineChart;
        chart?.resize?.();
        chart?.update?.("none");
      }
      animateDashboardChartPanel(panels.find((panel) => !panel.hidden));
    });
  };
  buttons.forEach((button, index) => {
    button.addEventListener("click", () => setView(button.dataset.dashboardClosureView));
    button.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + 1) % buttons.length;
      buttons[next].focus();
      setView(buttons[next].dataset.dashboardClosureView);
    });
  });
  root.dataset.dashboardClosureToggleReady = "true";
  setView("monthly");
}

function setDashboardChartEmptyState(panelId, isEmpty, title) {
  const panel = document.getElementById(panelId);
  if (!panel) return;
  panel.dataset.chartEmpty = String(isEmpty);
  let empty = panel.querySelector(".dashboard-chart-empty-state");
  if (!empty && isEmpty) {
    empty = document.createElement("div");
    empty.className = "dashboard-chart-empty-state";
    empty.setAttribute("role", "status");
    panel.appendChild(empty);
  }
  if (empty) {
    empty.hidden = !isEmpty;
    if (isEmpty) empty.innerHTML = renderListEmptyState(title, "ลองเปลี่ยนหรือล้างตัวกรองเพื่อดูข้อมูลโครงการ", "search");
  }
}

function updateProjectOrgComparison(filtered) {
  initDashboardClosureToggle();
  filtered = getDueClosureProjects(filtered);
  const summary = document.getElementById("dashboardClosureCaptionStaff");
  if (summary) summary.dataset.count = String(filtered.length);
  updateDashboardClosureCaption();
  const caption = document.getElementById("projectOrgComparisonCaptionStaff");
  if (!caption) return;
  const filters = getStaffProjectTrackingFilters();
  const grouped = new Map();
  filtered.forEach((project) => {
    const group = String(project.orgGroup || "").trim() || "ไม่ระบุองค์กรใหญ่";
    const org = String(project.orgName || "").trim() || "ไม่ระบุฝ่าย / ชมรม";
    const suborganization = filters.level === "orgName";
    const key = suborganization ? JSON.stringify([group, org]) : group;
    if (!grouped.has(key)) grouped.set(key, {
      name: suborganization ? `${org} · ${group}` : group, orgGroup: group, orgName: org,
      eligible: 0, closed: 0, approved: 0, pendingProjects: [], closedProjects: []
    });
    const row = grouped.get(key);
    row.approved += getProjectComparisonApprovedBudget(project);
    if (!isProjectTerminalWithoutClosure(project)) {
      row.eligible++;
      if (isProjectClosed(project)) {
        row.closed++;
        row.closedProjects.push(project);
      } else row.pendingProjects.push(project);
    }
  });
  const rows = Array.from(grouped.values()).sort(getProjectStatusOrgComparator(filters.level));
  setDashboardChartEmptyState("closureOrgPanelStaff", rows.length === 0, "ไม่มีข้อมูลสถานะการปิดโครงการตามตัวกรอง");
  const unit = filters.level === "orgGroup" ? "องค์กรใหญ่" : "ฝ่าย / ชมรม";
  const title = document.getElementById("projectOrgComparisonTitleStaff");
  if (title) title.textContent = `การปิดโครงการแยกตาม${unit}`;
  caption.textContent = `แยกตาม${unit} · ${rows.length} ${unit}`;
  caption.title = "ใช้โครงการชุดเดียวกับมุมมองรายเดือน · ไม่นับยกเลิก / ไม่ปิดโครงการ";
  const pending = (row) => row.eligible - row.closed;
  const closureChart = document.getElementById("projectOrgClosureChartStaff");
  closureChart?.style.setProperty("--closure-visible-rows", String(Math.max(1, Math.min(6, rows.length))));
  const largestCount = Math.max(1, ...rows.map((row) => Math.max(row.closed, pending(row))));
  const step = Math.max(1, Math.ceil(largestCount / 4));
  const maxProjects = step * 4;
  const axis = document.getElementById("projectOrgClosureAxisStaff");
  if (axis) {
    axis.hidden = !rows.length;
    axis.innerHTML = Array.from({ length: 5 }, (_, index) => `<span style="left:${index * 25}%">${(index * step).toLocaleString("th-TH")}</span>`).join("");
  }
  const emptyChart = () => renderListEmptyState("ไม่พบโครงการที่ตรงกับตัวกรอง", "ลองเปลี่ยนหรือล้างตัวกรอง", "search");
  if (closureChart) closureChart.innerHTML = rows.length ? rows.map((row, index) => `<div class="project-closure-chart-row">
    <div class="project-closure-chart-name"><strong>${escapeHtml(row.name)}</strong></div>
    <div class="project-closure-chart-plot">
      <button type="button" class="project-closure-chart-series" data-closure-row="${index}" data-closure-status="pending" aria-expanded="false" aria-label="ยังไม่ปิด ${pending(row).toLocaleString("th-TH")} โครงการ ดูรายละเอียด"><span class="project-closure-chart-bar is-pending" style="width:${pending(row) / maxProjects * 100}%"><span>${pending(row).toLocaleString("th-TH")}</span></span></button>
      <button type="button" class="project-closure-chart-series" data-closure-row="${index}" data-closure-status="closed" aria-expanded="false" aria-label="ปิดแล้ว ${row.closed.toLocaleString("th-TH")} โครงการ ดูรายละเอียด"><span class="project-closure-chart-bar is-closed" style="width:${row.closed / maxProjects * 100}%"><span>${row.closed.toLocaleString("th-TH")}</span></span></button>
      ${row.eligible ? "" : '<span class="project-closure-no-projects">ไม่มีโครงการที่ต้องปิด</span>'}
    </div>
  </div>`).join("") : emptyChart();
  bindProjectClosureDetails(closureChart, rows, filters.level);
  bindProjectClosureLegend(closureChart);
  syncProjectClosureSeries(closureChart);
  if (typeof syncDashboardComparisonHeights === "function") syncDashboardComparisonHeights();

}

function renderProjectClosureDetails(row, status, level) {
  const projects = status === "closed" ? row.closedProjects : row.pendingProjects;
  const label = status === "closed" ? "ปิดแล้ว" : "ยังไม่ปิด";
  let items;
  if (level === "orgName") {
    items = projects.map((project) => `<li>${escapeHtml([project.code, project.name || "ไม่ระบุชื่อโครงการ"].filter(Boolean).join(" · "))}</li>`);
  } else {
    const departments = new Map();
    projects.forEach((project) => {
      const name = String(project.orgName || "").trim() || "ไม่ระบุฝ่าย / ชมรม";
      departments.set(name, (departments.get(name) || 0) + 1);
    });
    items = Array.from(departments).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "th"))
      .map(([name, count]) => `<li><span>${escapeHtml(name)}</span><strong>${count.toLocaleString("th-TH")} โครงการ</strong></li>`);
  }
  return `<header class="project-closure-details-header"><strong>${escapeHtml(row.name)}</strong><p class="closure-status-summary" data-status="${status === "closed" ? "closed" : "pending"}">${label} ${projects.length.toLocaleString("th-TH")} โครงการตามตัวกรอง</p></header><div class="project-closure-details-list" tabindex="0" aria-label="รายการโครงการ">${items.length ? `<ul>${items.join("")}</ul>` : '<p>ไม่มีโครงการในสถานะนี้</p>'}</div>`;
}

function syncProjectClosureSeries(container) {
  if (!container?.querySelectorAll || !container.closureDetailsState) return;
  const { rows } = container.closureDetailsState;
  const pendingVisible = !container.classList.contains("hide-pending");
  const closedVisible = !container.classList.contains("hide-closed");
  const maximum = Math.max(1, ...rows.map((row) => Math.max(pendingVisible ? row.eligible - row.closed : 0, closedVisible ? row.closed : 0)));
  const step = Math.max(1, Math.ceil(maximum / 4));
  container.querySelectorAll("[data-closure-row]").forEach((button) => {
    const row = rows[Number(button.dataset.closureRow)];
    const value = button.dataset.closureStatus === "pending" ? row.eligible - row.closed : row.closed;
    const visible = button.dataset.closureStatus === "pending" ? pendingVisible : closedVisible;
    button.querySelector(".project-closure-chart-bar").style.width = `${visible ? value / (step * 4) * 100 : 0}%`;
    button.setAttribute("aria-hidden", String(!visible));
    button.tabIndex = visible ? 0 : -1;
  });
  const axis = document.getElementById("projectOrgClosureAxisStaff");
  if (axis) axis.innerHTML = Array.from({ length: 5 }, (_, index) => `<span style="left:${index * 25}%">${(index * step).toLocaleString("th-TH")}</span>`).join("");
}

function bindProjectClosureLegend(container) {
  if (!container?.classList) return;
  document.querySelectorAll("[data-closure-toggle]").forEach((button) => {
    if (button.dataset.bound) return;
    button.dataset.bound = "true";
    button.addEventListener("click", () => {
      const hidden = container.classList.toggle(`hide-${button.dataset.closureToggle}`);
      button.setAttribute("aria-pressed", String(!hidden));
      container.hideClosureDetails?.();
      syncProjectClosureSeries(container);
    });
  });
}

function bindProjectClosureDetails(container, rows, level) {
  if (!container?.addEventListener) return;
  container.closureDetailsState = { rows, level };
  container.hideClosureDetails?.();
  if (container.dataset.detailsBound) return;
  container.dataset.detailsBound = "true";
  let popup, activeButton, hideTimer;
  const cancelHide = () => clearTimeout(hideTimer);
  const hide = () => {
    cancelHide();
    if (popup) popup.hidden = true;
    activeButton?.setAttribute("aria-expanded", "false");
    activeButton = null;
  };
  container.hideClosureDetails = hide;
  const scheduleHide = () => { cancelHide(); hideTimer = setTimeout(hide, 750); };
  const show = (button) => {
    cancelHide();
    const state = container.closureDetailsState;
    const row = state.rows[Number(button.dataset.closureRow)];
    if (!row) return;
    if (!popup) {
      popup = document.createElement("div");
      popup.className = "project-closure-details-popup";
      popup.id = "projectClosureDetailsPopupStaff";
      popup.setAttribute("role", "dialog");
      popup.setAttribute("aria-label", "รายละเอียดโครงการ");
      popup.addEventListener("mouseenter", cancelHide);
      popup.addEventListener("mouseleave", scheduleHide);
      popup.addEventListener("focusin", cancelHide);
      popup.addEventListener("focusout", (event) => {
        if (!popup.contains(event.relatedTarget)) scheduleHide();
      });
      document.body.appendChild(popup);
    }
    if (activeButton === button && !popup.hidden) return;
    activeButton?.setAttribute("aria-expanded", "false");
    activeButton = button;
    button.setAttribute("aria-expanded", "true");
    button.setAttribute("aria-controls", popup.id);
    popup.innerHTML = renderProjectClosureDetails(row, button.dataset.closureStatus, state.level);
    popup.hidden = false;
    const rect = button.querySelector(".project-closure-chart-bar").getBoundingClientRect();
    const width = popup.offsetWidth;
    const height = popup.offsetHeight;
    popup.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
    popup.style.top = `${Math.max(8, rect.bottom + height + 8 < window.innerHeight ? rect.bottom + 8 : rect.top - height - 8)}px`;
  };
  const buttonFor = (event) => event.target.closest?.("[data-closure-row]");
  const hoveredButtonFor = (event) => {
    const bar = event.target.closest?.(".project-closure-chart-bar");
    if (!bar) return null;
    const rect = bar.getBoundingClientRect();
    return rect.width > 0 && event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom
      ? bar.closest("[data-closure-row]") : null;
  };
  container.addEventListener("mouseover", (event) => { const button = hoveredButtonFor(event); if (button) show(button); });
  container.addEventListener("mouseout", (event) => {
    const bar = event.target.closest?.(".project-closure-chart-bar");
    if (bar && !bar.contains(event.relatedTarget)) scheduleHide();
  });
  container.addEventListener("mouseleave", scheduleHide);
  container.addEventListener("focusout", (event) => {
    if (!popup?.contains(event.relatedTarget)) scheduleHide();
  });
  container.addEventListener("focusin", (event) => {
    const button = buttonFor(event);
    if (button?.matches(":focus-visible")) show(button);
  });
  container.addEventListener("click", (event) => {
    const button = event.detail === 0 ? buttonFor(event) : hoveredButtonFor(event);
    if (button) show(button);
  });
  container.addEventListener("scroll", hide);
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") hide(); });
  document.addEventListener("click", (event) => { if (!container.contains(event.target) && !popup?.contains(event.target)) hide(); });
  window.addEventListener("resize", hide);
  window.addEventListener("scroll", hide);
}

function matchesProjectTrackingFilters(project, filters) {
  const closed = isProjectClosed(project);
  const terminal = isProjectTerminalWithoutClosure(project);
  const statusMatch = filters.status === "all" ||
    (filters.status === "pending" && !closed && !terminal) ||
    (filters.status === "approved" && isProjectApproved(project)) ||
    (filters.status === "closed" && closed) ||
    (filters.status === "terminal" && terminal);
  const advanceMatch = filters.advance === "all" ||
    (filters.advance === "borrowed" ? hasAdvanceBorrow(project) : !hasAdvanceBorrow(project));
  let monthMatch = true;
  if (filters.monthFrom || filters.monthTo) {
    const date = project.lastWorkDateObj || parseProjectDate(project.lastWorkDate);
    const month = date && !Number.isNaN(date.getTime())
      ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}` : "";
    monthMatch = Boolean(month) && (!filters.monthFrom || month >= filters.monthFrom) &&
      (!filters.monthTo || month <= filters.monthTo);
  }
  const orgMatch = !filters.orgs?.length || filters.orgs.includes(project[filters.level || "orgName"]);
  return statusMatch && advanceMatch && monthMatch && orgMatch;
}

function filterProjects({ ignoreOrganization = false } = {}) {
  const year = yearSelect ? yearSelect.value : "all";
  const orgGroup = !ignoreOrganization && orgTypeSelect ? orgTypeSelect.value : "all";
  const org = !ignoreOrganization && orgSelect ? orgSelect.value : "all";
  const searchTerm = projectSearchInput ? projectSearchInput.value.trim().toLowerCase() : "";

  const trackingFilters = activeProjectStatusContext === "staff"
    ? getStaffProjectTrackingFilters() : { status: "all", advance: "all" };
  if (ignoreOrganization) trackingFilters.orgs = [];
  const mine = trackingFilters.scope === "mine";
  const viewerId = mine ? projectStudentId(window.sgcuAuth?.auth?.currentUser?.email) : "";
  const reviewers = mine ? dashboardReviewerIndexes.get(selectedProjectSourceYear) : null;
  return projects.filter((p) => {
    if (mine && (!viewerId || reviewers?.get(normalizeProjectReviewer(p.closeChecker)) !== viewerId)) return false;
    const yearMatch = year === "all" || p.year === year;
    const compareGroups = trackingFilters.level === "orgGroup" && trackingFilters.orgs?.length;
    const groupMatch = compareGroups || orgGroup === "all" || p.orgGroup === orgGroup;
    const orgMatch = trackingFilters.orgs?.length || org === "all" || p.orgName === org;
    let searchText = "";
    if (searchTerm) {
      searchText = p.searchText;
      if (!searchText) {
        searchText = [
          p.code,
          p.name,
          p.orgName,
          p.orgGroup,
          p.statusMain,
          p.status
        ]
          .map((v) => (v || "").toString().toLowerCase())
          .join(" ");
        p.searchText = searchText;
      }
    }
    const searchMatch = !searchTerm || searchText.includes(searchTerm);

    return yearMatch && groupMatch && orgMatch && searchMatch && matchesProjectTrackingFilters(p, trackingFilters);
  });
}

function updateSummaryCards(filtered) {
  const total = filtered.length;
  let pending = 0;
  let approved = 0;
  let closed = 0;
  let totalBudget = 0;

  filtered.forEach((p) => {
    if (!isProjectClosed(p) && !isProjectTerminalWithoutClosure(p)) {
      pending += 1;
    }
    if (isProjectApproved(p)) {
      approved += 1;
    }
    if (isProjectClosed(p)) {
      closed += 1;
    }
    totalBudget += p.budget || 0;
  });

  // 🔧 เช็คว่ามี element ก่อน
  if (totalProjectsEl)   totalProjectsEl.textContent   = total;
  if (pendingProjectsEl) pendingProjectsEl.textContent = pending;
  if (approvedProjectsEl) approvedProjectsEl.textContent = approved;
  if (closedProjectsEl)  closedProjectsEl.textContent  = closed;
  if (totalBudgetEl)     totalBudgetEl.textContent     = formatMoney(totalBudget);

  return { total, pending, approved, closed, totalBudget };
}

function syncDashboardFilterOptions(selectEl, values) {
  if (!selectEl) return "all";
  const current = selectEl.value || "all";
  const uniqueValues = Array.from(
    new Set(values.map((v) => (v || "").toString().trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "th-TH"));

  while (selectEl.options.length) {
    selectEl.remove(0);
  }

  const baseOption = document.createElement("option");
  baseOption.value = "all";
  baseOption.textContent = "ทั้งหมด";
  selectEl.appendChild(baseOption);

  uniqueValues.forEach((value) => {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = value;
    selectEl.appendChild(opt);
  });

  if (uniqueValues.includes(current)) {
    selectEl.value = current;
  } else {
    selectEl.value = "all";
  }

  return selectEl.value;
}

function isClubDebtProject(project) {
  if (!project || typeof project !== "object") return false;
  const advanceStatus = (project.advanceStatus || "").toString().trim();
  const closeStatus = (project.statusClose || "").toString().trim();
  const decreeCloseStatus = (project.statusCloseDecree || "").toString().trim(); // BA
  const daysToDeadline = Number(project.daysToDeadline);
  const advanceAmount = Number(project.advanceAmount || 0);
  const debtAdvanceStatuses = new Set([
    "โครงการรับเงินแล้ว",
    "เหรัญญิกรับเงินจากกิจการนิสิต"
  ]);
  return (
    debtAdvanceStatuses.has(advanceStatus) &&
    Number.isFinite(daysToDeadline) &&
    daysToDeadline < 0 &&
    (closeStatus !== "ส่งกิจการนิสิตเรียบร้อย" &&
      (closeStatus !== "ไม่ส่งปิดโครงการ" && decreeCloseStatus === "รอปิดโครงการ")) &&
    Number.isFinite(advanceAmount) &&
    advanceAmount !== 0
  );
}

function getClubDebtSummaryScope(sourceProjects) {
  const orgGroupFilter = orgTypeSelect ? orgTypeSelect.value : "all";
  const orgFilter = orgSelect ? orgSelect.value : "all";
  const getFallbackGroups = () => Array.from(
    new Set(
      (sourceProjects || [])
        .map((project) => (project.orgGroup || "").toString().trim())
        .filter(Boolean)
    )
  ).sort((a, b) => b.localeCompare(a, "th"));
  const getFallbackOrgs = (group) => Array.from(
    new Set(
      (sourceProjects || [])
        .filter((project) => !group || group === "all" || project.orgGroup === group)
        .map((project) => (project.orgName || "").toString().trim())
        .filter(Boolean)
    )
  );

  if (orgGroupFilter === "all" && orgFilter === "all") {
    const labels = typeof getChartOrgGroups === "function"
      ? getChartOrgGroups()
      : getFallbackGroups();
    return {
      labels,
      unit: "ประเภทองค์กร",
      resolveLabel: (project) => {
        const group = (project.orgGroup || "").toString().trim();
        return labels.includes(group) ? group : null;
      }
    };
  }

  if (orgFilter === "all") {
    const labels = typeof getOrgsByGroup === "function"
      ? getOrgsByGroup(orgGroupFilter)
      : getFallbackOrgs(orgGroupFilter);
    return {
      labels,
      unit: "ฝ่าย / ชมรม",
      resolveLabel: (project) => {
        const org = (project.orgName || "").toString().trim() || "(ไม่ระบุฝ่าย/ชมรม)";
        return labels.length && !labels.includes(org) ? null : org;
      }
    };
  }

  return {
    labels: [orgFilter],
    unit: "ฝ่าย / ชมรม",
    resolveLabel: (project) => {
      const org = (project.orgName || "").toString().trim() || "(ไม่ระบุฝ่าย/ชมรม)";
      return org === orgFilter ? org : null;
    }
  };
}

function getInsightOrganization(project, level) {
  const orgGroup = String(project.orgGroup || "").trim() || "ไม่ระบุองค์กรใหญ่";
  const orgName = String(project.orgName || "").trim() || "ไม่ระบุฝ่าย / ชมรม";
  return {
    key: level === "orgName" ? JSON.stringify([orgGroup, orgName]) : orgGroup,
    name: level === "orgName" ? `${orgName} · ${orgGroup}` : orgGroup,
    orgGroup, orgName
  };
}

function getInsightOrganizationLevel() {
  const filters = typeof getStaffProjectTrackingFilters === "function"
    ? getStaffProjectTrackingFilters() : { level: "orgGroup", orgs: [] };
  return filters.level === "orgGroup" && new Set(filters.orgs || []).size === 1
    ? "orgName" : filters.level;
}

function sortInsightOrganizations(rows, level) {
  return rows.sort(getProjectStatusOrgComparator(level));
}

function buildClubDebtSummaryRows(sourceProjects) {
  if (typeof activeProjectStatusContext !== "undefined" && activeProjectStatusContext === "staff") {
    const level = getInsightOrganizationLevel();
    const groups = new Map();
    for (const project of sourceProjects || []) {
      if (!isClubDebtProject(project)) continue;
      const organization = getInsightOrganization(project, level);
      if (!groups.has(organization.key)) groups.set(organization.key, {
        ...organization, totalDebt: 0, projectCount: 0, maxOverdueDays: 0
      });
      const row = groups.get(organization.key);
      row.totalDebt += Number(project.advanceAmount || 0);
      row.projectCount += 1;
      row.maxOverdueDays = Math.max(row.maxOverdueDays, Math.abs(Number(project.daysToDeadline)));
    }
    return {
      rows: sortInsightOrganizations([...groups.values()], level).map(row => ({ ...row, orgName: row.name })),
      unit: level === "orgName" ? "ฝ่าย / ชมรม" : "ประเภทองค์กร"
    };
  }
  const scope = getClubDebtSummaryScope(sourceProjects);
  const rowsByLabel = new Map();
  scope.labels.forEach((label) => {
    rowsByLabel.set(label, {
      orgName: label,
      totalDebt: 0,
      projectCount: 0,
      maxOverdueDays: 0
    });
  });

  (sourceProjects || []).forEach((project) => {
    if (!isClubDebtProject(project)) return;
    const label = scope.resolveLabel(project);
    if (!label) return;
    const amount = Number(project.advanceAmount || 0);
    const overdueDays = Math.abs(Number(project.daysToDeadline || 0));
    const current = rowsByLabel.get(label) || {
      orgName: label,
      totalDebt: 0,
      projectCount: 0,
      maxOverdueDays: 0
    };
    current.totalDebt += amount;
    current.projectCount += 1;
    current.maxOverdueDays = Math.max(current.maxOverdueDays, overdueDays);
    rowsByLabel.set(label, current);
  });

  return {
    rows: Array.from(rowsByLabel.values()),
    unit: scope.unit
  };
}

function updateClubDebtSummary(filtered) {
  const totalEl = document.getElementById("clubDebtTotalStaff");
  const captionEl = document.getElementById("clubDebtCaptionStaff");
  const chartCaptionEl = document.getElementById("clubDebtSummaryChartCaptionStaff");
  const chartInnerEl = document.getElementById("clubDebtSummaryChartInnerStaff");
  const chartCanvasEl = document.getElementById("clubDebtSummaryChartStaff");
  const ageCaptionEl = document.getElementById("clubDebtAgeCaptionStaff");
  const ageCanvasEl = document.getElementById("clubDebtAgeChartStaff");
  const ageLegendEl = document.getElementById("clubDebtAgeLegendStaff");

  if (!totalEl && !captionEl && !chartCaptionEl && !chartCanvasEl && !ageCaptionEl && !ageCanvasEl && !ageLegendEl) return;
  initDashboardDebtToggle();

  const { rows, unit } = buildClubDebtSummaryRows(filtered);
  const totalDebt = rows.reduce((sum, row) => sum + row.totalDebt, 0);
  const projectCount = rows.reduce((sum, row) => sum + row.projectCount, 0);
  const activeDebtRows = rows.filter((row) => row.totalDebt !== 0 || row.projectCount > 0);
  const countEl = document.getElementById("clubDebtProjectCountStaff");
  if (countEl) countEl.textContent = projectCount.toLocaleString("th-TH");

  if (totalEl) {
    totalEl.textContent = formatMoney(totalDebt);
  }
  if (captionEl) {
    captionEl.textContent = `แสดงผล ${projectCount.toLocaleString("th-TH")} โครงการ`;
  }
  if (chartCaptionEl) {
    chartCaptionEl.textContent = "ยอดหนี้ค้างส่งเอกสารแยกตามองค์กร · หน่วยบาท";
  }
  renderCompactDebtRows(activeDebtRows.map((row) => ({
    label: row.orgName, amount: row.totalDebt, count: row.projectCount,
    note: `ค้างสูงสุด ${row.maxOverdueDays.toLocaleString("th-TH")} วัน`, color: "#f9a8d4"
  })), document.getElementById("clubDebtCompactOrgsStaff"));
  const ageColors = ["#fbcfe8", "#f9a8d4", "#ec4899", "#9d174d"];
  renderCompactDebtRows(buildClubDebtAgeBuckets(filtered).map((bucket, index) => ({
    label: bucket.label, amount: bucket.totalDebt, count: bucket.projectCount,
    color: ageColors[index]
  })), document.getElementById("clubDebtCompactAgeStaff"));
  updateClubDebtSummaryChart(activeDebtRows, chartCanvasEl, chartInnerEl);
  updateClubDebtAgeChart(filtered, ageCanvasEl, ageCaptionEl, ageLegendEl);
}

function renderInsightEmptyState(container, title) {
  const filters = getStaffProjectTrackingFilters();
  const filtered = filters.status !== "all" || filters.advance !== "all" ||
    filters.monthFrom || filters.monthTo || filters.orgs.length ||
    (orgTypeSelect?.value && orgTypeSelect.value !== "all") ||
    (orgSelect?.value && orgSelect.value !== "all") || projectSearchInput?.value.trim();
  container.innerHTML = renderListEmptyState(
    filtered ? "ไม่พบรายการตามตัวกรองที่เลือก" : title,
    filtered ? "ลองเปลี่ยนหรือล้างตัวกรองเพื่อดูรายการอื่น" : "สำหรับปีการศึกษาที่เลือก",
    filtered ? "search" : "document"
  );
  if (filtered) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn-ghost";
    button.textContent = "ล้างตัวกรอง";
    button.addEventListener("click", () => resetProjectFilters("staff"));
    container.querySelector(".list-empty-state").append(button);
  }
  fitInsightChartViewport(container);
}

function renderCompactDebtRows(rows, container) {
  if (!container) return;
  const total = rows.reduce((sum, row) => sum + Math.abs(row.amount), 0);
  if (!rows.some((row) => row.count > 0)) {
    renderInsightEmptyState(container, "ไม่มีเงินยืมค้างปิดโครงการ");
    return;
  }
  container.innerHTML = rows.map((row) => {
    const percent = total ? Math.abs(row.amount) / total * 100 : 0;
    return `<div class="debt-compact-row">
      <div class="debt-compact-label"><span>${escapeHtml(row.label)}</span><strong>${formatMoney(row.amount)} <small>บาท</small></strong></div>
      <div class="debt-compact-track" aria-hidden="true"><span style="width:${percent}%;background:${row.color}"></span></div>
      <div class="debt-compact-meta"><span>${row.count.toLocaleString("th-TH")} โครงการ${row.note ? ` · ${escapeHtml(row.note)}` : ""}</span><span>${percent.toFixed(1)}%</span></div>
    </div>`;
  }).join("");
  fitInsightChartViewport(container);
}

function fitInsightChartViewport(container) {
  if (!container?.querySelectorAll) return;
  container.insightRowsObserver?.disconnect();
  const rows = Array.from(container.querySelectorAll(".debt-compact-row"));
  const measure = () => {
    const height = rows.slice(0, 6).reduce((sum, row) => sum + row.getBoundingClientRect().height, 0);
    container.style.maxHeight = rows.length > 6 && height > 0 ? `${height}px` : "none";
    container.style.overflowY = rows.length > 6 ? "auto" : "visible";
    container.style.paddingRight = rows.length > 6 ? "6px" : "0";
    container.style.scrollbarGutter = rows.length > 6 ? "stable" : "auto";
  };
  measure();
  if (rows.length > 6 && typeof ResizeObserver !== "undefined") {
    container.insightRowsObserver = new ResizeObserver(measure);
    rows.slice(0, 6).forEach(row => container.insightRowsObserver.observe(row));
  }
}

function initDashboardDebtToggle() {
  const root = document.querySelector('.page-view[data-page="dashboard-staff"]');
  if (!root || root.dataset.dashboardDebtToggleReady === "true") return;
  const btns = Array.from(root.querySelectorAll("[data-dashboard-debt-view]"));
  const panels = Array.from(root.querySelectorAll("[data-dashboard-debt-panel]"));
  if (!btns.length || !panels.length) return;

  const setView = (view) => {
    const nextView = view === "age" ? "age" : "summary";
    btns.forEach((btn) => {
      const isActive = btn.dataset.dashboardDebtView === nextView;
      btn.classList.toggle("is-active", isActive);
      btn.tabIndex = isActive ? 0 : -1;
      btn.setAttribute("aria-selected", isActive ? "true" : "false");
    });
    panels.forEach((panel) => {
      panel.hidden = panel.dataset.dashboardDebtPanel !== nextView;
    });
    animateDashboardChartPanel(panels.find((panel) => !panel.hidden));
    window.requestAnimationFrame(() => {
      if (nextView === "age") {
        clubDebtAgeChart?.resize?.();
      } else {
        clubDebtSummaryChart?.resize?.();
      }
    });
  };

  btns.forEach((btn, index) => {
    btn.addEventListener("click", () => setView(btn.dataset.dashboardDebtView));
    btn.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? 0 : event.key === "End" ? btns.length - 1
        : (index + (event.key === "ArrowRight" ? 1 : -1) + btns.length) % btns.length;
      setView(btns[next].dataset.dashboardDebtView);
      btns[next].focus();
    });
  });
  root.dataset.dashboardDebtToggleReady = "true";
  setView("summary");
}

function buildClubDebtAgeBuckets(sourceProjects) {
  const buckets = [
    { key: "1-7", label: "1-7 วัน", min: 1, max: 7, totalDebt: 0, projectCount: 0 },
    { key: "8-14", label: "8-14 วัน", min: 8, max: 14, totalDebt: 0, projectCount: 0 },
    { key: "15-30", label: "15-30 วัน", min: 15, max: 30, totalDebt: 0, projectCount: 0 },
    { key: "30+", label: "มากกว่า 30 วัน", min: 31, max: Infinity, totalDebt: 0, projectCount: 0 }
  ];

  (sourceProjects || []).forEach((project) => {
    if (!isClubDebtProject(project)) return;
    const overdueDays = Math.abs(Number(project.daysToDeadline || 0));
    const bucket = buckets.find((item) => overdueDays >= item.min && overdueDays <= item.max);
    if (!bucket) return;
    bucket.totalDebt += Number(project.advanceAmount || 0);
    bucket.projectCount += 1;
  });

  return buckets;
}

function renderClubDebtAgeLegend(buckets, colors, legendEl) {
  if (!legendEl) return;
  legendEl.replaceChildren();
  buckets.forEach((bucket, index) => {
    const item = document.createElement("span");
    const dot = document.createElement("span");
    const text = document.createElement("span");
    item.className = "club-debt-age-legend-item";
    dot.className = "club-debt-age-legend-dot";
    dot.style.backgroundColor = colors[index] || "#d1d5db";
    text.textContent = bucket.label;
    const count = document.createElement("small");
    count.textContent = `${bucket.projectCount.toLocaleString("th-TH")} โครงการ`;
    const amount = document.createElement("strong");
    amount.textContent = `${formatMoney(bucket.totalDebt)} บาท`;
    item.append(dot, text, amount, count);
    legendEl.appendChild(item);
  });
}

function updateClubDebtAgeChart(filtered, chartCanvasEl, captionEl, legendEl) {
  if (!chartCanvasEl || typeof Chart === "undefined") return;

  const buckets = buildClubDebtAgeBuckets(filtered);
  const totalDebt = buckets.reduce((sum, bucket) => sum + bucket.totalDebt, 0);
  const totalProjects = buckets.reduce((sum, bucket) => sum + bucket.projectCount, 0);
  const activeColors = ["#fbcfe8", "#f9a8d4", "#ec4899", "#9d174d"];
  const emptyColors = ["rgba(209, 213, 219, 0.72)", "rgba(209, 213, 219, 0.18)", "rgba(209, 213, 219, 0.18)", "rgba(209, 213, 219, 0.18)"];
  const ageColors = totalDebt > 0 ? activeColors : emptyColors;

  if (captionEl) {
    captionEl.textContent = "";
  }
  renderClubDebtAgeLegend(buckets, ageColors, legendEl);

  const chartData = {
    labels: buckets.map((bucket) => bucket.label),
    datasets: [
      {
        data: totalDebt > 0 ? buckets.map((bucket) => Math.abs(bucket.totalDebt)) : [1, 0, 0, 0],
        backgroundColor: ageColors,
        borderColor: "#ffffff",
        borderWidth: 2,
        pointStyle: "circle"
      }
    ]
  };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    cutout: "70%",
    plugins: {
      legend: { display: false },
      centerText: {
        text: totalProjects.toLocaleString("th-TH"), subText: "โครงการ",
        color: "#111827", fontFamily: "Kanit", fontSize: 24, subFontSize: 12
      },
      tooltip: {
        enabled: totalDebt > 0,
        callbacks: {
          title: (items) => items?.[0]?.label || "",
          label: (ctx) => {
            const bucket = buckets[ctx.dataIndex];
            if (!bucket || bucket.projectCount <= 0) return "ไม่มีรายการ";
            const percent = totalDebt > 0 ? (Math.abs(bucket.totalDebt) / Math.abs(totalDebt)) * 100 : 0;
            return [
              `ยอดหนี้: ${formatMoney(bucket.totalDebt)} บาท (${percent.toFixed(1)}%)`,
              `จำนวนโครงการ: ${bucket.projectCount.toLocaleString("th-TH")} โครงการ`
            ];
          }
        }
      }
    }
  };

  if (clubDebtAgeChart) {
    clubDebtAgeChart.data = chartData;
    clubDebtAgeChart.options = options;
    clubDebtAgeChart.update("none");
    return;
  }

  clubDebtAgeChart = new Chart(chartCanvasEl.getContext("2d"), {
    type: "doughnut",
    data: chartData,
    options
  });
}

function resizeClubDebtSummaryChart(rows, chartInnerEl) {
  if (!chartInnerEl) return;
  const isMobile = window.matchMedia("(max-width: 720px)").matches;
  const wrapLabel = typeof getClosureAxisWrappedLabel === "function"
    ? getClosureAxisWrappedLabel
    : (label) => label;
  const countWrappedLines = typeof getWrappedLineCount === "function"
    ? getWrappedLineCount
    : (label) => (Array.isArray(label) ? label.length : 1);
  const labels = rows.map((row) => row.orgName);
  const maxWrappedLines = labels.reduce((max, label) => {
    return Math.max(max, countWrappedLines(wrapLabel(label)));
  }, 1);
  const baseHeight = 220;
  const perLabel = isMobile
    ? Math.max(56, 22 + maxWrappedLines * 14)
    : Math.max(56, 16 + maxWrappedLines * 13);
  chartInnerEl.style.height = `${Math.max(baseHeight, Math.max(rows.length, 1) * perLabel)}px`;
  if (clubDebtSummaryChart) clubDebtSummaryChart.resize();
}

function formatProjectMoneyAxisTick(value, scale) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  const axisValues = [scale?.min, scale?.max, ...(scale?.ticks || []).map((tick) => tick.value)];
  const useMillions = axisValues.some((tick) => Math.abs(Number(tick)) >= 1000000);
  return useMillions
    ? `${(num / 1000000).toLocaleString("th-TH", { maximumFractionDigits: 2 })} ล้าน`
    : new Intl.NumberFormat("th-TH", { notation: "compact", maximumFractionDigits: 1 }).format(num);
}

const clubDebtValueLabelsPlugin = {
  id: "clubDebtValueLabels",
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    ctx.save();
    ctx.font = "500 11px 'Kanit', sans-serif";
    ctx.fillStyle = "#9d174d";
    ctx.textBaseline = "middle";
    chart.getDatasetMeta(0).data.forEach((bar, index) => {
      const value = Number(chart.data.datasets[0].data[index]);
      if (!value) return;
      const label = formatMoney(value);
      const x = Math.min(bar.x + 8, chart.width - ctx.measureText(label).width - 4);
      ctx.fillText(label, x, bar.y);
    });
    ctx.restore();
  }
};

function updateClubDebtSummaryChart(rows, chartCanvasEl, chartInnerEl) {
  if (!chartCanvasEl || typeof Chart === "undefined") return;
  const wrapLabel = typeof getClosureAxisWrappedLabel === "function"
    ? getClosureAxisWrappedLabel
    : (label) => label;
  const isMobile = window.matchMedia("(max-width: 720px)").matches;
  const yAxisWidth = isMobile ? 110 : 145;

  const labels = rows.length ? rows.map((row) => row.orgName) : ["ไม่มีรายการ"];
  const data = rows.length ? rows.map((row) => Math.abs(row.totalDebt)) : [0];
  const metaByLabel = new Map(rows.map((row) => [row.orgName, row]));
  const maxDebt = data.reduce((max, value) => Math.max(max, value), 0);
  const axisMax = maxDebt > 0 ? Math.ceil((maxDebt * 1.1) / 1000) * 1000 : 1000;
  const chartData = {
    labels,
    datasets: [
      {
        label: "ยอดหนี้",
        data,
        backgroundColor: rows.length ? "#f9a8d4" : "rgba(209, 213, 219, 0.72)",
        borderColor: rows.length ? "#db2777" : "#d1d5db",
        borderWidth: 0,
        borderSkipped: false,
        borderRadius: {
          topLeft: 0,
          bottomLeft: 0,
          topRight: 8,
          bottomRight: 8
        },
        maxBarThickness: 26,
        pointStyle: "rectRounded"
      }
    ]
  };
  const options = {
    indexAxis: "y",
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    layout: { padding: { right: isMobile ? 54 : 115 } },
    plugins: {
      legend: { display: false },
      tooltip: {
        enabled: rows.length > 0,
        callbacks: {
          title: (items) => items?.[0]?.label || "",
          label: (ctx) => {
            const row = metaByLabel.get(ctx.label);
            if (!row) return "ยังไม่มีรายการหนี้สโมสร";
            return [
              `ยอดหนี้: ${formatMoney(row.totalDebt)} บาท`,
              `จำนวนโครงการ: ${row.projectCount.toLocaleString("th-TH")} โครงการ`,
              `ค้างนานสุด: ${row.maxOverdueDays.toLocaleString("th-TH")} วัน`
            ];
          }
        }
      },
      externalAxisLabels: {
        y: {
          enabled: true,
          width: yAxisWidth,
          gap: 8,
          formatter: (label) => wrapLabel(label)
        }
      }
    },
    scales: {
      x: {
        beginAtZero: true,
        max: axisMax,
        grid: { color: "rgba(0, 0, 0, 0.1)" },
        ticks: {
          font: { family: "Kanit", size: 11 },
          color: "#64748b",
          maxTicksLimit: isMobile ? 4 : 5,
          callback(value) {
            return formatProjectMoneyAxisTick(value, this);
          }
        }
      },
      y: {
        grid: { display: false },
        border: { display: false },
        afterFit(scale) {
          scale.width = yAxisWidth;
        },
        ticks: {
          display: false,
          autoSkip: false,
          padding: 6,
          callback(value) {
            return wrapLabel(this.getLabelForValue(value));
          }
        }
      }
    }
  };

  resizeClubDebtSummaryChart(rows, chartInnerEl);
  if (clubDebtSummaryChart) {
    clubDebtSummaryChart.data = chartData;
    clubDebtSummaryChart.options = options;
    clubDebtSummaryChart.update("none");
    return;
  }

  clubDebtSummaryChart = new Chart(chartCanvasEl.getContext("2d"), {
    type: "bar",
    plugins: [clubDebtValueLabelsPlugin],
    data: chartData,
    options
  });
}

function getPastUnapprovedProjects(filtered, now = new Date(), hideNoClose = true) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "numeric", day: "numeric"
  }).formatToParts(now);
  const part = (type) => Number(parts.find((item) => item.type === type).value);
  const today = Date.UTC(part("year"), part("month") - 1, part("day"));
  return filtered.flatMap((project) => {
    if (isProjectApproved(project) || isProjectCancelled(project)) return [];
    if (hideNoClose && (project.statusClose || "").toString().trim() === "ไม่ส่งปิดโครงการ") return [];
    const date = parseProjectDate(project.lastWorkDateObj || project.lastWorkDate);
    if (!date) return [];
    const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    const days = Math.floor((today - day) / 86400000);
    return days > 0 ? [{ project, date, days }] : [];
  }).sort((a, b) => b.days - a.days);
}

function buildPastUnapprovedAgeBuckets(items) {
  const buckets = [
    { label: "1–7 วัน", min: 1, max: 7, color: "#fbcfe8", count: 0 },
    { label: "8–14 วัน", min: 8, max: 14, color: "#f9a8d4", count: 0 },
    { label: "15–30 วัน", min: 15, max: 30, color: "#ec4899", count: 0 },
    { label: "มากกว่า 30 วัน", min: 31, max: Infinity, color: "#9d174d", count: 0 }
  ];
  for (const item of items) {
    const bucket = buckets.find((row) => item.days >= row.min && item.days <= row.max);
    if (bucket) bucket.count += 1;
  }
  return buckets;
}

function buildPastUnapprovedOrgBuckets(items, level = "orgGroup") {
  const buckets = new Map();
  for (const { project } of items) {
    const organization = getInsightOrganization(project, level);
    if (!buckets.has(organization.key)) buckets.set(organization.key, {
      ...organization, label: organization.name, count: 0, color: "#f9a8d4"
    });
    buckets.get(organization.key).count += 1;
  }
  return sortInsightOrganizations([...buckets.values()], level);
}

function renderPastUnapprovedChart(items) {
  const chart = document.getElementById("pastUnapprovedChartStaff");
  if (!chart) return;
  const view = chart.dataset.view === "age" ? "age" : "org";
  const level = getInsightOrganizationLevel();
  const buckets = view === "org"
    ? buildPastUnapprovedOrgBuckets(items, level) : buildPastUnapprovedAgeBuckets(items);
  const description = view === "org"
    ? `แยกตาม${level === "orgName" ? "ฝ่าย / ชมรม" : "ประเภทองค์กร"}`
    : "แบ่งตามวันที่ผ่านวันปฏิบัติงานวันสุดท้าย";
  chart.setAttribute("aria-label", "จำนวนโครงการที่ยังไม่อนุมัติ " + description);
  document.querySelectorAll("[data-past-unapproved-view]").forEach((button) => {
    const active = button.dataset.pastUnapprovedView === view;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
    button.onclick = () => {
      chart.dataset.view = button.dataset.pastUnapprovedView;
      renderPastUnapprovedChart(items);
      animateDashboardChartPanel(chart);
    };
  });
  const total = document.getElementById("pastUnapprovedTotalStaff");
  const oldest = document.getElementById("pastUnapprovedOldestStaff");
  if (total) total.textContent = items.length.toLocaleString("th-TH");
  if (oldest) oldest.textContent = Math.max(0, ...items.map((item) => item.days)).toLocaleString("th-TH");
  if (!items.length) {
    renderInsightEmptyState(chart, "ไม่มีโครงการเลยกำหนดที่รออนุมัติ");
    return;
  }
  chart.innerHTML = items.length ? buckets.map((bucket) => {
    const percent = bucket.count / items.length * 100;
    return `<div class="debt-compact-row">
      <div class="debt-compact-label"><span>${escapeHtml(bucket.label)}</span><strong>${bucket.count.toLocaleString("th-TH")} <small>โครงการ</small></strong></div>
      <div class="debt-compact-track" aria-hidden="true"><span style="width:${percent}%;background:${bucket.color}"></span></div>
      <div class="debt-compact-meta"><span>ของโครงการที่ต้องตรวจสอบ</span><span>${percent.toFixed(1)}%</span></div>
    </div>`;
  }).join("") : '<p class="chart-caption">ไม่พบโครงการที่เลยกำหนดจัดและยังไม่อนุมัติตามตัวกรอง</p>';
  fitInsightChartViewport(chart);
}

function updatePastUnapprovedProjects(filtered) {
  const body = document.getElementById("pastUnapprovedTableBodyStaff");
  const count = document.getElementById("pastUnapprovedCountStaff");
  if (!body || !count) return;
  const toggle = document.getElementById("pastUnapprovedHideNoCloseStaff");
  if (toggle) toggle.onchange = () => {
    updatePastUnapprovedProjects(filtered);
    const wrapper = body.closest(".project-table-wrapper");
    if (!wrapper) return;
    wrapper.scrollTop = 0;
    wrapper.getAnimations?.().forEach((animation) => animation.cancel());
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      wrapper.animate?.([
        { opacity: 0.35, transform: "translateY(6px)" },
        { opacity: 1, transform: "translateY(0)" }
      ], { duration: 220, easing: "ease-out" });
    }
  };
  const hideNoClose = toggle ? toggle.checked : true;
  const items = getPastUnapprovedProjects(filtered, new Date(), hideNoClose);
  count.textContent = `แสดงผล ${items.length.toLocaleString("th-TH")} โครงการ`;
  renderPastUnapprovedChart(items);
  body.replaceChildren();
  if (!items.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 5;
    cell.className = "list-empty-cell";
    cell.innerHTML = renderListEmptyState(
      "ไม่พบโครงการที่เลยกำหนดจัดและยังไม่อนุมัติ",
      hideNoClose
        ? "ลองปรับตัวกรอง หรือปิดตัวเลือกซ่อนโครงการที่ไม่ส่งปิดเพื่อดูรายการเพิ่มเติม"
        : "ไม่มีรายการตามตัวกรองที่เลือก ลองปรับตัวกรองเพื่อดูโครงการอื่น",
      "calendar"
    );
    row.append(cell);
    body.append(row);
    return;
  }
  items.forEach(({ project, date, days }) => {
    const row = document.createElement("tr");
    row.className = "project-row";
    row.style.cursor = "pointer";
    row.tabIndex = 0;
    row.setAttribute("role", "button");
    row.setAttribute("aria-label", `ดูรายละเอียดโครงการ ${project.name || project.code || ""}`);
    const cells = [
      ["col-code", "รหัสโครงการ", project.code || "-"],
      ["col-name", "ชื่อโครงการ", project.name || "(ไม่ระบุชื่อโครงการ)"],
      ["col-year", "วันปฏิบัติงานวันสุดท้าย", date.toLocaleDateString("th-TH")],
      ["col-status", "สถานะอนุมัติล่าสุด", project.statusMain || project.approvalStatus || "ไม่ระบุสถานะ"],
      ["col-budget", "ผ่านกำหนดจัดแล้ว", `${days.toLocaleString("th-TH")} วัน`]
    ];
    cells.forEach(([className, label, value]) => {
      const cell = document.createElement("td");
      cell.className = className;
      cell.dataset.label = label;
      const valueEl = document.createElement("span");
      valueEl.className = "past-unapproved-cell-value";
      if (className === "col-status") valueEl.classList.add(...statusMainToBadgeClass(value).split(" "));
      valueEl.textContent = value;
      cell.append(valueEl);
      if (className === "col-name") {
        const org = document.createElement("div");
        org.className = "kpi-caption";
        org.textContent = project.orgName || project.orgGroup || "-";
        cell.append(org);
      }
      row.append(cell);
    });
    row.addEventListener("click", () => openProjectModal(project));
    row.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openProjectModal(project);
      }
    });
    body.append(row);
  });
}

function updateDashboardInsights(filtered, summary) {
  if (!summary) return;
  if (
    !closureRateEl &&
    !approvalRateEl &&
    !avgBudgetEl &&
    !activeOrgCountEl &&
    !topOrgNameEl &&
    !recentProjectsListEl &&
    !longestOpenListEl &&
    !longestOpenTableCaptionEl &&
    !longestOpenTableBodyEl &&
    !document.getElementById("clubDebtTotalStaff") &&
    !document.getElementById("clubDebtSummaryChartStaff") &&
    !document.getElementById("clubDebtAgeChartStaff")
  ) {
    return;
  }

  const total = summary.total || 0;
  const closureEligibleProjects = filtered.filter((p) => !isProjectTerminalWithoutClosure(p));
  const closureEligibleTotal = closureEligibleProjects.length;
  const closed = closureEligibleProjects.filter(isProjectClosed).length;
  const approved = summary.approved || 0;
  const totalBudget = summary.totalBudget || 0;

  const closureRate = closureEligibleTotal ? (closed / closureEligibleTotal) * 100 : 0;
  const approvalRate = total ? (approved / total) * 100 : 0;
  const avgBudget = total ? totalBudget / total : 0;

  if (closureRateEl) closureRateEl.textContent = `${closureRate.toFixed(1)}%`;
  if (closureRateCaptionEl) {
    closureRateCaptionEl.textContent = closureEligibleTotal
      ? `${closed} จาก ${closureEligibleTotal} โครงการที่ต้องปิด`
      : "ยังไม่มีโครงการที่ต้องปิดในตัวกรองนี้";
  }
  if (closureRateBarEl) {
    closureRateBarEl.style.width = `${Math.min(closureRate, 100)}%`;
  }
  if (closureRateDonutCanvas) {
    const closedList = closureEligibleProjects.filter(isProjectClosed);
    closureRateDonutChart = updateDonutChart(
      closureRateDonutChart,
      closureRateDonutCanvas,
      closureRate,
      "#ec4899",
      getDonutTooltipLines(closedList)
    );
  }

  if (approvalRateEl) approvalRateEl.textContent = `${approvalRate.toFixed(1)}%`;
  if (approvalRateCaptionEl) {
    approvalRateCaptionEl.textContent = total
      ? `${approved} จาก ${total} โครงการอนุมัติแล้ว`
      : "ยังไม่มีโครงการในตัวกรองนี้";
  }
  if (approvalRateBarEl) {
    approvalRateBarEl.style.width = `${Math.min(approvalRate, 100)}%`;
  }
  if (approvalRateDonutCanvas) {
    const approvedList = filtered.filter(isProjectApproved);
    approvalRateDonutChart = updateDonutChart(
      approvalRateDonutChart,
      approvalRateDonutCanvas,
      approvalRate,
      "#f472b6",
      getDonutTooltipLines(approvedList)
    );
  }

  if (avgBudgetEl) avgBudgetEl.textContent = formatMoney(avgBudget);
  if (avgBudgetCaptionEl) {
    avgBudgetCaptionEl.textContent = `งบรวม ${formatMoney(totalBudget)} บาท`;
  }

  if (activeOrgCountEl || activeOrgCaptionEl) {
    const activeOrgs = new Set(
      filtered.map((p) => (p.orgName || "").trim()).filter(Boolean)
    );
    const yearOrgFilters = getProjectOrgFiltersForYear();
    const allOrgCount = yearOrgFilters.length
      ? new Set(yearOrgFilters.map((o) => (o.name || "").trim()).filter(Boolean)).size
      : activeOrgs.size;

    if (activeOrgCountEl) {
      activeOrgCountEl.textContent = activeOrgs.size.toLocaleString("th-TH");
    }
    if (activeOrgCaptionEl) {
      activeOrgCaptionEl.textContent = allOrgCount
        ? `จากทั้งหมด ${allOrgCount.toLocaleString("th-TH")} หน่วยงาน`
        : "จำนวนหน่วยงานทั้งหมดไม่ระบุ";
    }
  }

  if (topOrgNameEl || topOrgBudgetEl) {
    const orgTotals = new Map();
    filtered.forEach((p) => {
      const name = (p.orgName || "").trim() || "(ไม่ระบุฝ่าย/ชมรม)";
      const budget = Number(p.budget || 0);
      orgTotals.set(name, (orgTotals.get(name) || 0) + budget);
    });

    let topOrg = null;
    orgTotals.forEach((value, name) => {
      if (!topOrg || value > topOrg.total) {
        topOrg = { name, total: value };
      }
    });

    if (topOrgNameEl) {
      topOrgNameEl.textContent = topOrg ? topOrg.name : "-";
    }
    if (topOrgBudgetEl) {
      topOrgBudgetEl.textContent = topOrg
        ? `${formatMoney(topOrg.total)} บาท`
        : "ยังไม่มีข้อมูล";
    }
  }

  updateClubDebtSummary(filtered);

  const renderRankList = (listEl, items, emptyText) => {
    if (!listEl) return;
    listEl.innerHTML = "";
    if (!items.length) {
      const li = document.createElement("li");
      li.className = "list-empty-item";
      li.innerHTML = renderListEmptyState(emptyText, "รายการโครงการจะแสดงที่นี่เมื่อมีข้อมูล");
      listEl.appendChild(li);
      return;
    }

    items.forEach((item) => {
      const li = document.createElement("li");
      const title = document.createElement("span");
      const value = document.createElement("span");
      title.className = "rank-item-title";
      value.className = "rank-item-value";
      title.textContent = item.title;
      value.textContent = item.value;
      li.append(title, value);
      listEl.appendChild(li);
    });
  };

  const recentItems = [...filtered]
    .map((p) => {
      let date = p.lastWorkDateObj;
      if (!date) {
        date = parseProjectDate(p.lastWorkDate);
        if (date) p.lastWorkDateObj = date;
      }
      return date ? { project: p, date } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.date - a.date)
    .slice(0, 3)
    .map(({ project, date }) => {
      const name = (project.name || "").trim() || "(ไม่ระบุชื่อโครงการ)";
      const code = (project.code || "").trim();
      return {
        title: code ? `${name} (${code})` : name,
        value: date.toLocaleDateString("th-TH")
      };
    });

  renderRankList(recentProjectsListEl, recentItems, "ยังไม่มีวันที่อัปเดตโครงการ");

  const today = new Date();
  const longestOpenTabs = Array.from(document.querySelectorAll("[data-longest-open-tab]"));
  const longestOpenDaysHeaderEl = document.getElementById("longestOpenDaysHeaderStaff");
  const activeLongestOpenTab =
    longestOpenTabs.find((tab) => tab.classList.contains("is-active"))?.dataset.longestOpenTab || "overdue";
  const openItemsBase = [...filtered]
    .map((p) => {
      const rawDays = projectClosureDays(p, today);
      if (rawDays === null) return null;
      const overdueDays = Math.max(0, rawDays);
      const waitingDays = Math.max(0, -rawDays);
      const statusText = (p.statusClose || "").trim() || "-";
      return {
        project: p,
        code: (p.code || "").trim(),
        name: (p.name || "").trim() || "(ไม่ระบุชื่อโครงการ)",
        org: (p.orgName || "").trim() || "(ไม่ระบุฝ่าย/ชมรม)",
        hasAdvanceBorrow: hasAdvanceBorrow(p),
        assistant: (p.closeChecker || "").trim() || "-",
        status: statusText,
        statusBadge: `<span class="${statusCloseToBadgeClass(statusText)}">${escapeHtml(statusText)}</span>`,
        rawDays,
        overdueDays,
        waitingDays
      };
    })
    .filter(Boolean);

  const overdueItemsRaw = openItemsBase
    .filter((item) => item.rawDays > 0)
    .sort((a, b) => b.overdueDays - a.overdueDays)
    .map((item) => ({
      ...item,
      days: item.overdueDays,
      title: item.code ? `${item.name} (${item.code})` : item.name,
      value: `ค้าง ${item.overdueDays.toLocaleString("th-TH")} วัน`
    }));

  const waitingItemsRaw = openItemsBase
    .filter((item) => item.rawDays <= 0)
    .sort((a, b) => a.waitingDays - b.waitingDays)
    .map((item) => ({
      ...item,
      days: item.waitingDays,
      title: item.code ? `${item.name} (${item.code})` : item.name,
      value: item.waitingDays === 0
        ? "ครบกำหนดวันนี้"
        : `เหลือ ${item.waitingDays.toLocaleString("th-TH")} วัน`
    }));

  const assistantFilterValue = syncDashboardFilterOptions(
    longestOpenAssistantFilterEl,
    openItemsBase.map((item) => item.assistant)
  );
  const statusFilterValue = syncDashboardFilterOptions(
    longestOpenStatusFilterEl,
    openItemsBase.map((item) => item.status)
  );

  longestOpenTabs.forEach((tab) => {
    const isActive = tab.dataset.longestOpenTab === activeLongestOpenTab;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-selected", isActive ? "true" : "false");
    if (!tab.dataset.boundClick) {
      tab.addEventListener("click", () => {
        if (tab.classList.contains("is-active")) return;
        longestOpenTabs.forEach((candidate) => {
          candidate.classList.toggle("is-active", candidate === tab);
          candidate.setAttribute("aria-selected", candidate === tab ? "true" : "false");
        });
        if (typeof refreshProjectStatus === "function") {
          refreshProjectStatus(activeProjectStatusContext);
        } else {
          updateDashboardInsights(filtered, summary);
        }
        animateProjectTabRows(document.getElementById("longestOpenTableBodyStaff"));
      });
      tab.dataset.boundClick = "true";
    }
  });

  const matchesFilters = (item) =>
    (assistantFilterValue === "all" || item.assistant === assistantFilterValue) &&
    (statusFilterValue === "all" || item.status === statusFilterValue);
  const overdueItems = overdueItemsRaw.filter(matchesFilters);
  const openItems = activeLongestOpenTab === "waiting" ? waitingItemsRaw.filter(matchesFilters) : overdueItems;
  const overdueBadge = document.getElementById("longestOpenOverdueCountStaff");
  if (overdueBadge && longestOpenTableBodyEl) {
    overdueBadge.textContent = overdueItems.length.toLocaleString("th-TH");
    overdueBadge.hidden = overdueItems.length === 0;
  }

  if (longestOpenTableCaptionEl) {
    longestOpenTableCaptionEl.textContent = `ทั้งหมด ${openItems.length.toLocaleString("th-TH")} โครงการ`;
  }
  if (longestOpenDaysHeaderEl) {
    longestOpenDaysHeaderEl.textContent = activeLongestOpenTab === "waiting" ? "วันถึงกำหนด" : "ยอดวันที่ค้าง";
  }

  renderRankList(
    longestOpenListEl,
    openItems,
    activeLongestOpenTab === "waiting" ? "ยังไม่มีโครงการรอปิด" : "ยังไม่มีโครงการที่ค้างปิด"
  );

  if (longestOpenTableBodyEl) {
    lastLongestOpenProjects = openItems.map((item) => item.project).filter(Boolean);
    longestOpenTableBodyEl.innerHTML = "";
    if (!openItems.length) {
      const tr = document.createElement("tr");
      const emptyText = activeLongestOpenTab === "waiting" ? "ยังไม่มีโครงการรอปิด" : "ยังไม่มีโครงการที่ค้างปิด";
      tr.innerHTML = `<td colspan="5" class="list-empty-cell">${renderListEmptyState(emptyText, "รายการโครงการจะแสดงที่นี่เมื่อมีข้อมูล")}</td>`;
      longestOpenTableBodyEl.appendChild(tr);
    } else {
      openItems.forEach((item, idx) => {
        const tr = document.createElement("tr");
        tr.classList.add("project-row");
        if (item.hasAdvanceBorrow) tr.classList.add("project-row-advance");
        tr.dataset.longestOpenIdx = String(idx);
        tr.dataset.workProjectCode = item.code;
        const orgText = item.org ? `<span class="kpi-caption">${escapeHtml(item.org)}</span>` : "";
        tr.style.cursor = "pointer";
        tr.tabIndex = 0;
        tr.setAttribute("role", "button");
        tr.setAttribute("aria-label", `ดูรายละเอียดโครงการ ${item.name}`);
        tr.innerHTML = `
          <td class="col-code" data-label="รหัสโครงการ">${escapeHtml(item.code)}</td>
          <td class="col-name" data-label="ชื่อโครงการ">${escapeHtml(item.name)}<br>${orgText}</td>
          <td class="col-assistant" data-label="ผู้รับผิดชอบ">${escapeHtml(item.assistant)}</td>
          <td class="col-status" data-label="สถานะปิดโครงการ">${item.statusBadge || escapeHtml(item.status)}</td>
          <td class="col-budget" data-label="${activeLongestOpenTab === "waiting" ? "วันถึงกำหนด" : "ยอดวันที่ค้าง"}" style="text-align:right;">${item.value}</td>
        `;
        const openProjectDetail = () => {
          if (item.project) openProjectModal(item.project);
        };
        tr.addEventListener("click", openProjectDetail);
        tr.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openProjectDetail();
          }
        });
        longestOpenTableBodyEl.appendChild(tr);
      });
    }

    if (!longestOpenTableBodyEl.dataset.boundClick) {
      longestOpenTableBodyEl.addEventListener("click", (e) => {
        const row = e.target.closest("tr[data-longest-open-idx]");
        if (!row || !longestOpenTableBodyEl.contains(row)) return;
        const idx = Number(row.dataset.longestOpenIdx);
        const project = lastLongestOpenProjects[idx];
        if (project) openProjectModal(project);
      });
      longestOpenTableBodyEl.dataset.boundClick = "true";
    }
  }
}

// Keep each series in its own slot, like the organization closure bars.
const dashboardSeriesSlotsPlugin = {
  id: "dashboardSeriesSlots",
  beforeDatasetsDraw(chart) {
    const metas = chart.data.datasets.map((_, index) => chart.getDatasetMeta(index)).filter((meta) => meta.type === "bar");
    if (!metas.length) return;
    metas.forEach((meta, seriesIndex) => {
      const scale = meta.iScale;
      const horizontal = scale.axis === "y";
      const count = Math.max(1, chart.data.labels.length);
      const available = (horizontal ? scale.height : scale.width) / count;
      const slot = Math.min(27, available * 0.72 / metas.length);
      meta.data.forEach((bar, index) => {
        const center = scale.getPixelForValue(index);
        bar[horizontal ? "y" : "x"] = center + (seriesIndex - (metas.length - 1) / 2) * slot;
        bar[horizontal ? "height" : "width"] = Math.min(21, slot * 0.78);
      });
    });
  }
};

function toggleDashboardChartSeries(chart, index) {
  const show = !chart.isDatasetVisible(index);
  const valueAxis = chart.options.indexAxis === "y" ? "x" : "y";
  if (chart.config.type === "line") {
    // Change the scale between fades, without visibly moving the remaining line.
    delete chart.options.scales[valueAxis].min;
    delete chart.options.scales[valueAxis].max;
    delete chart.options.scales[valueAxis].suggestedMax;
    chart.options.animation = false;
    chart.setDatasetVisibility(index, show);
    const canvas = chart.canvas;
    const revision = (chart.$seriesFadeRevision || 0) + 1;
    chart.$seriesFadeRevision = revision;
    chart.$seriesFade?.cancel();
    if (!canvas?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      chart.update("none");
      return;
    }
    const fadeOut = canvas.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 120, easing: "ease-out", fill: "forwards"
    });
    chart.$seriesFade = fadeOut;
    fadeOut.finished.then(() => {
      if (chart.$seriesFadeRevision !== revision || chart.canvas !== canvas) return;
      chart.update("none");
      const fadeIn = canvas.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 180, easing: "ease-in"
      });
      chart.$seriesFade = fadeIn;
      fadeOut.cancel();
      return fadeIn.finished;
    }).catch(() => {
      // A newer click supersedes the previous fade.
    });
    return;
  }
  if (chart.config.type === "bar" && chart.options.scales?.[valueAxis]) {
    const visibleValues = chart.data.datasets.flatMap((dataset, datasetIndex) =>
      (datasetIndex === index ? show : chart.isDatasetVisible(datasetIndex)) ? dataset.data : []
    );
    const maximum = Math.max(0, ...visibleValues.map((value) => Number(value) || 0));
    delete chart.options.scales[valueAxis].max;
    chart.options.scales[valueAxis].suggestedMax = maximum > 0 ? maximum * 1.08 : 1;
  }
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const motion = { duration: 280, easing: "easeOutCubic" };
  chart.options.animation = reducedMotion ? false : motion;
  const isBar = chart.config.type === "bar";
  const baseline = (context) => context.chart.scales[valueAxis].getPixelForValue(0);
  chart.options.transitions = {
    ...chart.options.transitions,
    show: {
      animation: motion,
      animations: { colors: { from: "transparent" }, ...(isBar ? { [valueAxis]: { from: baseline } } : {}) }
    },
    hide: {
      animation: motion,
      animations: {
        colors: { to: "transparent" },
        visible: { type: "boolean", easing: "linear", fn: (from) => from },
        ...(isBar ? { [valueAxis]: { to: baseline } } : {})
      }
    }
  };
  if (reducedMotion) {
    chart.setDatasetVisibility(index, show);
    chart.update("none");
  } else if (show) {
    chart.show(index);
  } else {
    chart.hide(index);
  }
}

function renderDashboardChartLegend(chart, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.replaceChildren();
  if (!chart) return;
  chart.data.datasets.forEach((dataset, index) => {
    const button = document.createElement("button");
    button.type = "button";
    const swatch = document.createElement("i");
    swatch.style.backgroundColor = index === 0 ? "#ec4899" : "#059669";
    swatch.setAttribute("aria-hidden", "true");
    button.append(swatch, document.createTextNode(dataset.label));
    button.setAttribute("aria-pressed", String(chart.isDatasetVisible(index)));
    button.addEventListener("click", () => {
      toggleDashboardChartSeries(chart, index);
      button.setAttribute("aria-pressed", String(chart.isDatasetVisible(index)));
    });
    container.appendChild(button);
  });
}

function updateTrendLineChart(filtered) {
  if (!trendLineChart) return;

  const buckets = new Map();
  getDueClosureProjects(filtered).forEach((p) => {
    const workDate = p.lastWorkDateObj || parseProjectDate(p.lastWorkDate);
    const key = `${workDate.getFullYear()}-${String(workDate.getMonth() + 1).padStart(2, "0")}`;
    if (!buckets.has(key)) {
      buckets.set(key, { date: new Date(workDate.getFullYear(), workDate.getMonth(), 1), pending: 0, closed: 0 });
    }
    buckets.get(key)[isProjectClosed(p) ? "closed" : "pending"] += 1;
  });

  const entries = Array.from(buckets.values()).sort((a, b) => a.date - b.date);
  if (activeProjectStatusContext === "staff") {
    setDashboardChartEmptyState("closureMonthlyPanelStaff", entries.length === 0, "ไม่มีข้อมูลสถานะการปิดโครงการตามตัวกรอง");
  }
  const trimmed = entries;
  const monthNamesShort = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  const formatMonthLabel = (date) => {
    const year = date.getFullYear() + 543;
    return `${monthNamesShort[date.getMonth()]} ${year}`;
  };
  trendLineChart.data.labels = trimmed.map(({ date }) => formatMonthLabel(date));
  trendLineChart.data.datasets = [
    { key: "pending", label: "ยังไม่ปิด", color: "#ec4899", fillColor: "rgba(236, 72, 153, 0.12)" },
    { key: "closed", label: "ปิดแล้ว", color: "#059669", fillColor: "rgba(5, 150, 105, 0.08)" }
  ].map(({ key, label, color, fillColor }) => ({
    type: "line", label,
    data: trimmed.map((entry) => entry[key]),
    borderColor: color, backgroundColor: fillColor, pointBackgroundColor: color,
    borderWidth: 2, pointRadius: trimmed.length === 1 ? 5 : 3,
    pointHoverRadius: 5, fill: true, tension: 0.35
  }));
  trendLineChart.options.plugins.legend = { display: false };
  // Recompute the range from the currently visible datasets.
  delete trendLineChart.options.scales.y.max;
  delete trendLineChart.options.scales.y.min;
  trendLineChart.options.plugins.filler = { propagate: false };
  trendLineChart.update("none");
  renderDashboardChartLegend(trendLineChart, "closureMonthlyLegendStaff");
}

function renderDonutExternalTooltip({ chart, tooltip }) {
  const container = chart?.canvas?.parentElement;
  if (!container) return;
  let tooltipEl = container.querySelector(".donut-chart-tooltip");
  if (!tooltipEl) {
    tooltipEl = document.createElement("div");
    tooltipEl.className = "donut-chart-tooltip";
    tooltipEl.setAttribute("role", "tooltip");
    container.appendChild(tooltipEl);
  }
  if (!tooltip || tooltip.opacity === 0) {
    tooltipEl.hidden = true;
    return;
  }
  const lines = (tooltip.body || []).flatMap((item) => item.lines || []).filter(Boolean);
  if (!lines.length) {
    tooltipEl.hidden = true;
    return;
  }
  const heading = document.createElement("strong");
  heading.textContent = "รายละเอียดทั้งหมด";
  const list = document.createElement("ul");
  lines.forEach((line) => {
    const item = document.createElement("li");
    item.textContent = String(line).replace(/^•\s*/, "");
    list.appendChild(item);
  });
  tooltipEl.replaceChildren(heading, list);
  tooltipEl.hidden = false;
}

function updateDonutChart(existingChart, canvasEl, percent, color, tooltipLines = null) {
  if (!canvasEl) return existingChart;
  const value = Math.max(0, Math.min(percent || 0, 100));
  const data = {
    labels: ["value", "rest"],
    datasets: [
      {
        data: [value, 100 - value],
        backgroundColor: [color, "#f3f4f6"],
        borderWidth: 0
      }
    ]
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "70%",
    plugins: {
      legend: { display: false },
      tooltip: {
        enabled: false,
        external: renderDonutExternalTooltip,
        filter: (item) => item.dataIndex === 0,
        callbacks: {
          label: () => tooltipLines || []
        }
      },
      centerText: {
        text: `${value.toFixed(1)}%`,
        subText: "",
        color: "#111827",
        fontFamily: "Kanit",
        fontSize: 20,
        subFontSize: 11
      }
    }
  };

  if (existingChart) {
    existingChart.data = data;
    existingChart.options = options;
    existingChart.update("none");
    return existingChart;
  }

  return new Chart(canvasEl.getContext("2d"), {
    type: "doughnut",
    data,
    options
  });
}

function initProjectPageHints() {
  const hint = document.createElement("div");
  hint.className = "dashboard-project-hint";
  hint.id = "projectDashboardHintStaff";
  hint.setAttribute("role", "tooltip");
  hint.hidden = true;
  document.body.appendChild(hint);
  let owner;
  function hide() {
    if (!owner) return;
    if (!owner.hasAttribute("title")) owner.title = hint.textContent;
    const descriptions = (owner.getAttribute("aria-describedby") || "").split(/\s+/)
      .filter(id => id && id !== hint.id);
    if (descriptions.length) owner.setAttribute("aria-describedby", descriptions.join(" "));
    else owner.removeAttribute("aria-describedby");
    hint.hidden = true;
    owner = null;
  }
  function show(event) {
    if (owner?.contains(event.target)) return;
    hide();
    const target = event.target.closest?.("[title]");
    if (!target?.title || !target.closest('.page-view:is([data-page="dashboard-staff"], [data-page="project-status"]), #filterBarHostDashboardStaff.is-floating-open')) return;
    owner = target;
    hint.textContent = owner.title;
    owner.removeAttribute("title");
    owner.setAttribute("aria-describedby", [owner.getAttribute("aria-describedby"), hint.id].filter(Boolean).join(" "));
    hint.hidden = false;
    const rect = owner.getBoundingClientRect();
    const center = event.type === "mouseover" ? event.clientX : rect.left + rect.width / 2;
    hint.style.left = `${Math.max(8, Math.min(center - hint.offsetWidth / 2, innerWidth - hint.offsetWidth - 8))}px`;
    hint.style.top = `${rect.bottom + hint.offsetHeight + 8 <= innerHeight ? rect.bottom + 4 : Math.max(4, rect.top - hint.offsetHeight - 4)}px`;
  }
  for (const event of ["mouseover", "focusin"]) document.addEventListener(event, show);
  for (const event of ["mouseout", "focusout"]) document.addEventListener(event, e => {
    if (owner && !owner.contains(e.relatedTarget)) hide();
  });
  document.addEventListener("click", event => {
    if (event.target.closest?.(".heatmap-cell:not(.has-events)") && matchMedia("(hover: none)").matches) {
      show(event);
    } else {
      hide();
    }
  });
  window.addEventListener("hashchange", hide);
  document.addEventListener("keydown", e => { if (e.key === "Escape") hide(); });
  window.addEventListener("scroll", hide, true);
  window.addEventListener("resize", hide);
}

initProjectPageHints();

function initDashboardBudgetComparisonToggle() {
  const root = document.querySelector('.page-view[data-page="dashboard-staff"]');
  if (!root || root.dataset.dashboardBudgetToggleReady === "true") return;
  const btns = Array.from(root.querySelectorAll("[data-dashboard-budget-view]"));
  const panels = Array.from(root.querySelectorAll("[data-dashboard-budget-panel]"));
  const monthlyCaptionEl = root.querySelector("#kpiMonthlyCaption");
  const orgCaptionEl = root.querySelector("#projectBudgetComparisonCaptionStaff");
  const summaryCaptionEl = root.querySelector("#dashboardBudgetComparisonCaption");
  if (!btns.length || !panels.length) return;

  const setView = (view) => {
    const nextView = view === "org" ? "org" : "monthly";
    const isOrgView = nextView !== "monthly";
    if (root.dataset.dashboardBudgetView === nextView) return;
    root.dataset.dashboardBudgetView = nextView;
    btns.forEach((btn) => {
      const isActive = btn.dataset.dashboardBudgetView === nextView;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-selected", isActive ? "true" : "false");
    });
    panels.forEach((panel) => {
      panel.hidden = panel.dataset.dashboardBudgetPanel !== (isOrgView ? "org" : "monthly");
    });
    if (monthlyCaptionEl) monthlyCaptionEl.hidden = nextView !== "monthly";
    if (orgCaptionEl) orgCaptionEl.hidden = !isOrgView;
    if (summaryCaptionEl) {
      summaryCaptionEl.hidden = isOrgView;
      summaryCaptionEl.textContent = isOrgView
        ? "เปรียบเทียบงบที่อนุมัติและใช้จริงตามตัวกรอง"
        : "เปรียบเทียบงบที่อนุมัติและใช้จริงตามเดือน";
    }
    window.requestAnimationFrame(() => {
      if (root.dataset.dashboardBudgetView !== nextView) return;
      if (typeof syncDashboardComparisonHeights === "function") syncDashboardComparisonHeights();
      if (isOrgView) {
        if (typeof setActiveProjectStatusContext === "function") {
          setActiveProjectStatusContext("staff");
        }
        if (
          typeof updateProjectBudgetComparisonChart === "function" &&
          typeof getVisibleProjectsForContext === "function"
        ) {
          updateProjectBudgetComparisonChart(getVisibleProjectsForContext("staff"));
        }
        projectBudgetComparisonChart?.resize?.();
        projectBudgetComparisonChart?.update?.("none");
      } else {
        homeKpiChart?.resize?.();
      }
      animateDashboardChartPanel(panels.find((panel) => !panel.hidden));
    });
  };

  btns.forEach((btn) => {
    btn.addEventListener("click", () => setView(btn.dataset.dashboardBudgetView));
  });
  root.dataset.dashboardBudgetToggleReady = "true";
  setView("monthly");
}

function renderHomeHeatmap(sourceProjects = projects, container = homeHeatmapEl, monthsRow = homeHeatmapMonthsEl) {
  if (!container || !monthsRow) return;

  container.innerHTML = "";
  monthsRow.innerHTML = "";
  const heatmapYearEl = document.getElementById("homeHeatmapYear");
  const heatmapEmptyEl = document.getElementById("homeHeatmapEmpty");
  const hasProjects = Array.isArray(sourceProjects) && sourceProjects.length > 0;
  if (heatmapYearEl) heatmapYearEl.hidden = !hasProjects;
  if (heatmapEmptyEl) heatmapEmptyEl.hidden = hasProjects;
  if (!hasProjects) return;

  const today = new Date();
  const selectedYearBE = Number(selectedProjectSourceYear);
  const currentMonth = today.getMonth();
  const startYear = Number.isFinite(selectedYearBE) && selectedYearBE >= 2400
    ? selectedYearBE - 543
    : currentMonth >= 5
      ? today.getFullYear()
      : today.getFullYear() - 1;
  const endYear = startYear + 1;
  const monthNames = ["มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.", "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค."];

  const eventsByDate = {};
  let maxCount = 0;
  sourceProjects
    .filter((p) => (p.statusMain || "").trim() !== "ยกเลิกโครงการ")
    .forEach((p) => {
      let date = p.lastWorkDateObj;
      if (!date) {
        date = parseProjectDate(p.lastWorkDate);
        if (date) p.lastWorkDateObj = date;
      }
      if (!date || date < new Date(startYear, 5, 1) || date > new Date(endYear, 4, 31)) return;
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      if (!eventsByDate[key]) eventsByDate[key] = [];
      eventsByDate[key].push({
        project: p,
        title: p.name || "(ไม่ระบุชื่อโครงการ)",
        code: p.code || "-",
        start: date,
        org: p.orgName || "(ไม่ระบุฝ่าย/ชมรม)",
        status: mapProjectStatusToCalendarStatus(p),
        note: `รหัสโครงการ: ${p.code || "-"}`,
        budgetSource: p.fundSource || "-",
        year: p.year || "-"
      });
    });

  const yearStart = new Date(startYear, 5, 1);
  const yearEnd = new Date(endYear, 4, 31);
  const startOfGrid = new Date(yearStart);
  startOfGrid.setDate(yearStart.getDate() - yearStart.getDay());
  const endOfGrid = new Date(yearEnd);
  endOfGrid.setDate(yearEnd.getDate() + (6 - yearEnd.getDay()));

  for (let d = new Date(yearStart); d <= yearEnd; d.setDate(d.getDate() + 1)) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const count = (eventsByDate[key] || []).length;
    if (count > maxCount) maxCount = count;
  }

  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const totalWeeks = Math.ceil((endOfGrid - startOfGrid + 24 * 60 * 60 * 1000) / weekMs);
  const monthLabelPositions = {};
  for (let i = 0; i < 12; i++) {
    const month = (i + 5) % 12;
    const labelYear = month >= 5 ? startYear : endYear;
    const firstOfMonth = new Date(labelYear, month, 1);
    const diffWeeks = Math.floor((firstOfMonth - startOfGrid) / weekMs);
    if (diffWeeks >= 0 && diffWeeks < totalWeeks) {
      monthLabelPositions[diffWeeks] = monthNames[i];
    }
  }

  for (let week = 0; week < totalWeeks; week++) {
    const label = document.createElement("span");
    label.textContent = monthLabelPositions[week] || "";
    monthsRow.appendChild(label);
  }

  for (let week = 0; week < totalWeeks; week++) {
    for (let day = 0; day < 7; day++) {
      const date = new Date(startOfGrid);
      date.setDate(startOfGrid.getDate() + week * 7 + day);
      const isInYear = date >= yearStart && date <= yearEnd;

      const cell = document.createElement("div");
      cell.className = "heatmap-cell";

      if (!isInYear) {
        cell.classList.add("heatmap-cell-empty");
        container.appendChild(cell);
        continue;
      }

      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      const events = eventsByDate[key] || [];
      const count = events.length;
      const level = getHeatmapLevel(count, maxCount);
      cell.classList.add(`heat-${level}`);

      if (date.toDateString() === today.toDateString()) {
        cell.classList.add("heatmap-cell-today");
      }
      if (count > 0) {
        cell.classList.add("has-events");
        cell.title = `${date.toLocaleDateString("th-TH")} — ${count} โครงการ`;
        cell.addEventListener("click", () => {
          openCalendarDayModal(date, events);
        });
      } else {
        cell.title = `${date.toLocaleDateString("th-TH")} — 0 โครงการ`;
      }

      container.appendChild(cell);
    }
  }
}

function createDashboardMonthlyAxes(valueTicks) {
  return {
    scales: {
      x: {
        offset: true,
        grid: { offset: false, drawTicks: false },
        border: { display: false },
        afterFit(scale) {
          scale.height = 54;
        },
        ticks: { display: false }
      },
      y: {
        beginAtZero: true,
        afterFit(scale) { scale.width = Math.max(40, Math.ceil(scale.width)); },
        border: { display: false },
        grid: { color: "#f1f5f9", drawTicks: false },
        ticks: {
          maxTicksLimit: 5,
          padding: 8,
          font: { size: 11 },
          ...valueTicks
        }
      }
    },
    externalAxisLabels: {
      x: {
        enabled: true,
        height: 38,
        gap: 6,
        className: "chart-external-axis-month chart-external-axis-month-compact",
        compactMonths: true,
        formatter: (label) => formatMonthAxisLabel(label)
      }
    }
  };
}

function renderHomeKpis(sourceProjects = projects) {
  initDashboardBudgetComparisonToggle();
  const data = Array.isArray(sourceProjects) ? sourceProjects : (projects || []);
  // Empty filter results still need to reset every KPI and donut before clearing the monthly chart.
  const closedProjects = data.filter(isProjectClosed);

  const onTimeProjects = closedProjects.filter((p) => {
    const dur = getCloseDurationDays(p);
    if (dur !== null) {
      return dur <= 14; // ระยะเวลาปิดโครงการ (คอลัมน์ AZ) ไม่เกิน 14 วันถือว่าตรงเวลา
    }

    // fallback ถ้าไม่มีค่า duration ใช้ lastWorkDate เทียบ closeDueDate
    let due = p.closeDueDateObj;
    if (!due) {
      due = parseProjectDate(p.closeDueDate);
      if (due) p.closeDueDateObj = due;
    }
    let last = p.lastWorkDateObj;
    if (!last) {
      last = parseProjectDate(p.lastWorkDate);
      if (last) p.lastWorkDateObj = last;
    }
    if (!due || !last) return false;
    return last.getTime() <= due.getTime();
  });
  const onTimeCount = onTimeProjects.length;

  const onTimePercent = closedProjects.length
    ? (onTimeCount / closedProjects.length) * 100
    : 0;

  if (kpiOnTimeEl) {
    kpiOnTimeEl.textContent = `${onTimePercent.toFixed(1)}%`;
  }
  if (kpiOnTimeCaptionEl) {
    kpiOnTimeCaptionEl.textContent = closedProjects.length
      ? `${onTimeCount} จาก ${closedProjects.length} โครงการปิดภายใน 14 วัน`
      : data.length ? "ยังไม่มีโครงการที่ปิดแล้ว" : "ไม่มีข้อมูลตรงกับตัวกรอง";
  }
  if (kpiOnTimeBarEl) {
    kpiOnTimeBarEl.style.width = `${Math.min(onTimePercent, 100)}%`;
  }
  if (kpiOnTimeDonutCanvas) {
    kpiOnTimeDonutChart = updateDonutChart(
      kpiOnTimeDonutChart,
      kpiOnTimeDonutCanvas,
      onTimePercent,
      "#ec4899",
      getDonutTooltipLines(onTimeProjects)
    );
  }
  if (kpiOnTimeStaffEl) {
    kpiOnTimeStaffEl.textContent = `${onTimePercent.toFixed(1)}%`;
  }
  if (kpiOnTimeCaptionStaffEl) {
    kpiOnTimeCaptionStaffEl.textContent = closedProjects.length
      ? `${onTimeCount} จาก ${closedProjects.length} โครงการปิดภายใน 14 วัน`
      : data.length ? "ยังไม่มีโครงการที่ปิดแล้ว" : "ไม่มีข้อมูลตรงกับตัวกรอง";
  }

  const totalApproved = data.reduce(
    (sum, p) => sum + (p.approvedBudget100 ?? p.budget ?? 0),
    0
  );
  const totalActual = data.reduce(
    (sum, p) => sum + (p.actualBudget ?? 0),
    0
  );

  const usagePercent = totalApproved ? (totalActual / totalApproved) * 100 : 0;

  if (kpiBudgetUsageEl) {
    kpiBudgetUsageEl.textContent = `${usagePercent.toFixed(1)}%`;
  }
  if (kpiBudgetUsageCaptionEl) {
    kpiBudgetUsageCaptionEl.textContent =
      data.length ? `${formatMoney(totalActual)} จาก ${formatMoney(totalApproved)} บาท` : "ไม่มีข้อมูลตรงกับตัวกรอง";
  }
  if (kpiBudgetUsageBarEl) {
    kpiBudgetUsageBarEl.style.width = `${Math.min(usagePercent, 100)}%`;
  }
  if (kpiBudgetUsageDonutCanvas) {
    kpiBudgetUsageDonutChart = updateDonutChart(
      kpiBudgetUsageDonutChart,
      kpiBudgetUsageDonutCanvas,
      usagePercent,
      "#f472b6",
      getDonutTooltipLines(data, "actualBudget")
    );
  }
  if (kpiBudgetUsageStaffEl) {
    kpiBudgetUsageStaffEl.textContent = `${usagePercent.toFixed(1)}%`;
  }
  if (kpiBudgetUsageCaptionStaffEl) {
    kpiBudgetUsageCaptionStaffEl.textContent =
      data.length ? `${formatMoney(totalActual)} จาก ${formatMoney(totalApproved)} บาท` : "ไม่มีข้อมูลตรงกับตัวกรอง";
  }

  if (kpiClosedProjectsEl) {
    kpiClosedProjectsEl.textContent = closedProjects.length.toLocaleString("th-TH");
  }
  if (kpiClosedProjectsCaptionEl) {
    kpiClosedProjectsCaptionEl.textContent =
      `จาก ${data.length.toLocaleString("th-TH")} โครงการทั้งหมด`;
  }
  if (kpiClosedProjectsBarEl) {
    const closedPercent = data.length ? (closedProjects.length / data.length) * 100 : 0;
    kpiClosedProjectsBarEl.style.width = `${Math.min(closedPercent, 100)}%`;
  }
  if (kpiClosedProjectsStaffEl) {
    kpiClosedProjectsStaffEl.textContent = closedProjects.length.toLocaleString("th-TH");
  }
  if (kpiClosedProjectsCaptionStaffEl) {
    kpiClosedProjectsCaptionStaffEl.textContent =
      `จาก ${data.length.toLocaleString("th-TH")} โครงการทั้งหมด`;
  }

  const monthly = new Map();
  data.forEach((p) => {
    if (isProjectTerminalWithoutClosure(p)) return;
    let d = p.lastWorkDateObj;
    if (!d) {
      d = parseProjectDate(p.lastWorkDate);
      if (d) p.lastWorkDateObj = d;
    }
    if (!d) return;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    if (!monthly.has(key)) {
      monthly.set(key, { date: d, approved: 0, actual: 0, projectCount: 0, pendingCloseCount: 0 });
    }
    const bucket = monthly.get(key);
    bucket.approved += p.approvedBudget100 ?? p.budget ?? 0;
    bucket.actual += p.actualBudget ?? 0;
    bucket.projectCount += 1;
    if (!isProjectClosed(p)) {
      bucket.pendingCloseCount += 1;
    }
  });

  const monthNamesShort = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  const entries = Array.from(monthly.entries()).sort((a, b) => a[0].localeCompare(b[0]));

  const labels = entries.map(([, bucket]) => {
    const m = bucket.date.getMonth();
    const y = bucket.date.getFullYear() + 543;
    return `${monthNamesShort[m]} ${y}`;
  });
  const approvedData = entries.map(([, bucket]) => Math.round(bucket.approved));
  const actualData = entries.map(([, bucket]) => Math.round(bucket.actual));
  const actualBudgetStatuses = entries.map(([, bucket]) => {
    const pendingCloseCount = bucket.pendingCloseCount || 0;
    return {
      isFinalized: pendingCloseCount <= 0,
      pendingCloseCount,
      projectCount: bucket.projectCount || 0
    };
  });
  const actualBackgroundColors = actualBudgetStatuses.map((status) =>
    status.isFinalized ? "rgba(34, 197, 94, 0.18)" : "rgba(245, 158, 11, 0.22)"
  );
  const actualBorderColors = actualBudgetStatuses.map((status) =>
    status.isFinalized ? "#22c55e" : "#f59e0b"
  );

  if (kpiMonthlyCaptionEl) {
    kpiMonthlyCaptionEl.textContent = !data.length
      ? "ไม่มีข้อมูลตรงกับตัวกรอง"
      : labels.length ? "" : "ยังไม่มีวันที่สิ้นสุดการปฏิบัติงานของโครงการ";
  }
  renderHomeHeatmap(data, homeHeatmapEl, homeHeatmapMonthsEl);

  setDashboardChartEmptyState("budgetMonthlyPanelStaff", labels.length === 0, "ไม่มีข้อมูลเปรียบเทียบงบประมาณตามตัวกรอง");
  if (!labels.length) {
    if (homeKpiChart) {
      homeKpiChart.destroy();
      homeKpiChart = null;
      renderDashboardChartLegend(null, "budgetMonthlyLegendStaff");
    }
    return;
  }

  const chartData = {
    labels,
    datasets: [
      {
        label: "งบอนุมัติ",
        data: approvedData,
        backgroundColor: "rgba(236, 72, 153, 0.18)",
        borderColor: "#ec4899",
        borderWidth: 1.5,
        borderRadius: 8
      },
      {
        label: "ใช้จริง",
        data: actualData,
        backgroundColor: actualBackgroundColors,
        borderColor: actualBorderColors,
        borderWidth: 1.5,
        borderRadius: 8
      }
    ]
  };

  const monthlyAxes = createDashboardMonthlyAxes({
    callback(value) { return formatProjectMoneyAxisTick(value, this); }
  });
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: "nearest", axis: "x", intersect: false },
    layout: { autoPadding: false, padding: { top: 8 } },
    scales: monthlyAxes.scales,
    plugins: {
      legend: { display: false },
      externalAxisLabels: monthlyAxes.externalAxisLabels,
      tooltip: {

        callbacks: {
          label: (ctx) => {
            const label = ctx.dataset.label || "";
            const val = ctx.parsed.y || 0;
            return `${label}: ${formatMoney(val)} บาท`;
          },
          afterLabel: (ctx) => {
            if (ctx.dataset.label !== "ใช้จริง") return "";
            const status = actualBudgetStatuses[ctx.dataIndex];
            if (!status) return "";
            if (status.isFinalized) return "สถานะ: สรุปงบครบแล้ว";
            return [
              "สถานะ: ยังรอปิด/สรุปงบ",
              `${status.pendingCloseCount} จาก ${status.projectCount} โครงการ`
            ];
          }
        }
      }
    }
  };

  if (homeKpiChart) {
    homeKpiChart.data = chartData;
    homeKpiChart.options = options;
    homeKpiChart.update("none");
  } else {
    const ctx = document.getElementById("homeKpiChart");
    if (!ctx) return;
    homeKpiChart = new Chart(ctx, {
      type: "bar",
      plugins: [dashboardSeriesSlotsPlugin],
      data: chartData,
      options
    });
  }
  renderDashboardChartLegend(homeKpiChart, "budgetMonthlyLegendStaff");
}

function statusMainToBadgeClass(statusMain) {
  const s = (statusMain || "").trim();

  const approvedStatuses = ["อนุมัติโครงการ"];
  const rejectedStatuses = [
    "ไม่รับรองจากที่ประชุมนายก",
    "สภาไม่รับหลักการ",
    "ไม่ผ่านกมธ.วิสามัญ",
    "สภาไม่อนุมัติงบ",
    "ไม่ผ่านสภาใหญ่",
    "ยกเลิกโครงการ"
  ];
  const pendingStatuses = [
    PROJECT_PENDING_APPROVAL_STATUS,
    "ส่งขออนุมัติกิจการนิสิต",
    "ผ่านที่ประชุมนายกหรืออนุกรรมการ",
    "ผ่านสภารับหลักการ",
    "ผ่านกมธ.วิสามัญ",
    "ผ่านสภาอนุมัติงบ",
    "ผ่านสภาใหญ่",
    "รอแก้ไข"
  ];

  if (approvedStatuses.includes(s)) return "badge badge-approved";
  if (rejectedStatuses.includes(s)) return "badge badge-rejected";
  if (pendingStatuses.includes(s)) return "badge badge-pending";
  return "badge badge-draft";
}

function statusCloseToBadgeClass(statusClose) {
  const s = (statusClose || "").trim();

  if (s.includes("ผ่านเหรัญญิก") || s.includes("รอส่งกิจการนิสิต")) {
    return "badge badge-approved";
  }
  if (s.includes("ผ่านผู้ช่วยเหรัญญิก") || s.includes("เหรัญญิกตรวจสอบ")) {
    return "badge badge-warning";
  }
  return "badge badge-rejected";
}

function getDonutTooltipLines(projectsList, valueKey = null) {
  const groups = {};
  let total = 0;
  projectsList.forEach((p) => {
    const name = (p.orgGroup || "(ไม่ระบุ)").trim();
    const val = valueKey ? (p[valueKey] || 0) : 1;
    groups[name] = (groups[name] || 0) + val;
    total += val;
  });

  const sorted = Object.entries(groups)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);

  return sorted.map(([name, value]) => {
    const valueText = valueKey ? formatMoney(value) : value.toLocaleString("th-TH");
    const unit = valueKey ? " บาท" : " โครงการ";
    const percent = total > 0 ? ((value / total) * 100).toFixed(1) : "0.0";
    return `• ${name}: ${valueText}${unit} (${percent}%)`;
  });
}

/**
 * ใช้เฉพาะ "รายการโครงการ" ตาม logic:
 * if (วันนี้ยังไม่เลยกำหนด) → ใช้ H + สีตามเดิม
 * else (วันนี้เลยกำหนด)
 *   if (AR = "ส่งกิจการนิสิตเรียบร้อย" && AS != "รอปิดโครงการ")
 *      → ใช้ AS (เขียว)
 *   else → ใช้ AR (ส้ม)
 */
function getDisplayStatusForList(project) {
  const baseStatus = (project.statusMain || "").trim();           // H
  const statusAR = (project.statusClose || "").trim();            // AR
  const statusAS = (project.statusCloseDecree || "").trim();      // AS
  const d = typeof project.daysToDeadline === "number" && !isNaN(project.daysToDeadline)
    ? project.daysToDeadline
    : null;

  // ถ้ายังไม่เลยกำหนด (หรือไม่มีข้อมูลวัน) → ใช้ H และสีตามเดิม
  if (d === null || d >= 0) {
    if (!baseStatus) {
      return {
        text: PROJECT_PENDING_APPROVAL_STATUS,
        badgeClass: statusMainToBadgeClass(PROJECT_PENDING_APPROVAL_STATUS)
      };
    }
    return {
      text: baseStatus,
      badgeClass: statusMainToBadgeClass(baseStatus)
    };
  }

  // วันนี้เลยกำหนดแล้ว
  if (statusAR === "ส่งกิจการนิสิตเรียบร้อย" && statusAS !== "รอปิดโครงการ" && statusAS) {
    // ใช้ AS สีเขียว
    return {
      text: statusAS,
      badgeClass: "badge badge-approved"
    };
  }

  if (statusAR) {
    // ใช้ AR สีส้ม
    return {
      text: statusAR,
      badgeClass: "badge badge-pending"
    };
  }

  // fallback ถ้า AR/AS ว่าง ให้กลับไปใช้ H
  return {
    text: baseStatus || PROJECT_PENDING_APPROVAL_STATUS,
    badgeClass: statusMainToBadgeClass(baseStatus || PROJECT_PENDING_APPROVAL_STATUS)
  };
}

function updateTable(filteredProjects) {
  const tbody = tableBodyEl;
  if (!tbody) return;

  let html = "";
  filteredProjects.forEach((p, idx) => {
    const budgetVal = p.budget || 0;
    let budgetColor = "";
    if (budgetVal >= 1000000) {
      budgetColor = "color:#facc15; font-weight:700;";
    } else if (budgetVal >= 500000) {
      budgetColor = "color:#a855f7; font-weight:600;";
    } else if (budgetVal >= 100000) {
      budgetColor = "color:#3b82f6; font-weight:600;";
    } else {
      budgetColor = "color:inherit;";
    }

    const budgetText = formatMoney(budgetVal);
    const displayStatus = getDisplayStatusForList(p);
    const statusBadge = `<span class="${displayStatus.badgeClass}">${displayStatus.text || "-"}</span>`;
    const orgName = (p.orgName || "").trim();
    const orgMarkup = orgName ? `<div class="project-org">${orgName}</div>` : "";

    html += `
      <tr class="project-row" data-project-idx="${idx}">
        <td class="col-code">${p.code || ""}</td>
        <td class="col-name">
          <div class="project-name">${p.name || ""}</div>
          ${orgMarkup}
        </td>
        <td class="col-status">${statusBadge}</td>
        <td class="col-budget" style="${budgetColor}">${budgetText}</td>
      </tr>
    `;
  });

  tbody.innerHTML = html || `<tr><td colspan="4" class="list-empty-cell">${renderListEmptyState("ไม่พบโครงการที่ตรงกับตัวกรอง", "ลองเปลี่ยนหรือล้างตัวกรองเพื่อดูรายการอื่น", "search")}</td></tr>`;
  lastTableProjects = filteredProjects;

  if (!tbody.dataset.boundClick) {
    tbody.addEventListener("click", (e) => {
      const row = e.target.closest("tr[data-project-idx]");
      if (!row || !tbody.contains(row)) return;
      const idx = Number(row.dataset.projectIdx);
      const project = lastTableProjects[idx];
      if (project) openProjectModal(project);
    });
    tbody.dataset.boundClick = "true";
  }
}

async function focusProjectWorkIssue(row, type, allowRefresh = true) {
  const onDashboard = () => document.querySelector(".page-view.active")?.dataset.page === "dashboard-staff";
  if (!onDashboard()) throw new Error("Dashboard unavailable");
  await ensureProjectDataLoaded();
  if (row.year !== selectedProjectSourceYear && projectSourceConfigs.some(source => source.year === row.year)) {
    await switchProjectSourceYear(row.year);
  }
  if (!onDashboard()) throw new Error("Dashboard unavailable");
  const ctx = projectStatusContexts.staff;
  for (const select of [ctx.longestOpenAssistantFilterEl, ctx.longestOpenStatusFilterEl]) {
    if (select) select.value = "all";
  }
  resetProjectFilters("staff");
  const closure = type === "close";
  const tab = closure ? document.querySelector('[data-longest-open-tab="overdue"]')
    : document.querySelector('[data-project-check-type="' + type + '"]');
  tab?.click();
  const target = closure
    ? Array.from(ctx.longestOpenTableBodyEl.querySelectorAll("[data-work-project-code]"))
      .find(el => el.dataset.workProjectCode === row.requestNo)
    : Array.from(ctx.projectAdvanceBlockedTableBodyEl.querySelectorAll("tr.is-overdue [data-copy-project-code]"))
      .find(el => el.dataset.copyProjectCode.trim() === row.requestNo);
  if (!target || !projects.some(p => p.year === row.year && p.code.trim() === row.requestNo)) {
    if (allowRefresh && await forceRefreshProjectData("staff") && onDashboard()) {
      return focusProjectWorkIssue(row, type, false);
    }
    throw new Error("Project issue unavailable");
  }
  document.getElementById("projectWorkTargetStatus").hidden = true;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:"center", inline:"nearest"});
}
