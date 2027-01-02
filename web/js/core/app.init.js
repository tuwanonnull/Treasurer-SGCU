/* App init + wiring (DOMContentLoaded) */
function initMobileMenuViewport(menu, button, setState = setMobileMenuState) {
  const desktop = window.matchMedia("(min-width: 841px)");
  const closeOnDesktop = () => {
    if (desktop.matches && (menu.classList.contains("show") || button.getAttribute("aria-expanded") === "true")) {
      setState(menu, button, false);
    }
  };
  desktop.addEventListener("change", closeOnDesktop);
  closeOnDesktop();
}

function initMobileMenuGroups(groups) {
  const controllers = new Map();
  groups.forEach((group) => {
    const summary = group.querySelector("summary");
    if (!summary) return;
    let animation = null;
    let expanded = group.open;
    const setExpanded = (next) => {
      const startHeight = group.getBoundingClientRect().height;
      expanded = next;
      if (animation) {
        animation.onfinish = null;
        animation.cancel();
        animation = null;
      }
      group.style.overflow = "";
      group.classList.toggle("is-closing", !expanded);
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !group.animate) {
        group.open = expanded;
        group.classList.remove("is-closing");
        return;
      }
      group.open = expanded;
      const endHeight = group.getBoundingClientRect().height;
      group.open = true;
      group.style.overflow = "hidden";
      animation = group.animate(
        [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
        { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
      animation.onfinish = () => {
        group.open = group.classList.contains("is-single") || expanded;
        group.style.overflow = "";
        group.classList.remove("is-closing");
        animation = null;
      };
    };
    controllers.set(group, {
      isExpanded: () => animation ? expanded : group.open,
      close: immediate => setExpanded(false, immediate)
    });
    summary.addEventListener("click", (event) => {
      event.preventDefault();
      if (group.classList.contains("is-single")) {
        group.open = true;
        return;
      }
      const next = !(animation ? expanded : group.open);
      if (next) {
        controllers.forEach((controller, other) => {
          if (other !== group && !other.classList.contains("is-single") && controller.isExpanded()) {
            controller.close();
          }
        });
      }
      setExpanded(next);
    });
  });
}

(function installMeetingRoomAccessGuard() {
  let hasConfirmedStaffAccess =
    typeof staffAuthUser !== "undefined" && !!staffAuthUser;

  const removeRestrictedRoomOptions = () => {
    if (hasConfirmedStaffAccess) return;
    ["meetingRoomName", "meetingRescheduleRoom"].forEach((selectId) => {
      const select = document.getElementById(selectId);
      if (!select) return;
      Array.from(select.options).forEach((option) => {
        if ((option.textContent || "").includes("สตาฟจองเท่านั้น")) {
          option.remove();
        }
      });
      if (!select.value) select.selectedIndex = 0;
    });
  };

  window.addEventListener("sgcu:staff-auth-updated", (event) => {
    hasConfirmedStaffAccess = event?.detail?.hasStaff === true;
    removeRestrictedRoomOptions();
  });

  document.addEventListener("DOMContentLoaded", () => {
    removeRestrictedRoomOptions();
    const observer = new MutationObserver(removeRestrictedRoomOptions);
    observer.observe(document.body, { childList: true, subtree: true });
  });
})();

function runHeroSubtitleTyping() {
  const subtitle = document.querySelector(".home-hero-subtitle");
  if (!subtitle || subtitle.dataset.typingReady === "true") return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  const fullText = subtitle.textContent.replace(/\s+/g, " ").trim();
  if (!fullText) return;

  const graphemes =
    typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
      ? Array.from(new Intl.Segmenter("th", { granularity: "grapheme" }).segment(fullText), (part) => part.segment)
      : fullText.match(/[\s\S][\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]*/gu) || Array.from(fullText);

  subtitle.dataset.typingReady = "true";
  subtitle.textContent = "";

  const textNode = document.createTextNode("");
  const cursor = document.createElement("span");
  cursor.className = "typing-cursor";
  cursor.setAttribute("aria-hidden", "true");
  subtitle.appendChild(textNode);
  subtitle.appendChild(cursor);

  let index = 0;
  const speedMs = 28;
  const typingTimer = window.setInterval(() => {
    textNode.nodeValue += graphemes[index];
    index += 1;
    if (index >= graphemes.length) {
      window.clearInterval(typingTimer);
      window.setTimeout(() => cursor.remove(), 600);
    }
  }, speedMs);
}

async function initDailyVisitorCounter() {
  const dashboardVisitorCountEl = document.getElementById("dashboardVisitorCount");
  const dashboardVisitorAllTimeCountEl = document.getElementById("dashboardVisitorAllTimeCount");
  if (!dashboardVisitorCountEl || !dashboardVisitorAllTimeCountEl) return;

  const setCounterText = (dailyValue, allTimeValue) => {
    dashboardVisitorCountEl.textContent = dailyValue;
    dashboardVisitorAllTimeCountEl.textContent = allTimeValue;
  };

  setCounterText("...", "...");
  window.sgcuUniqueVisitorReady = window.sgcuVisitorCounter?.syncUniqueVisitorCount?.()
      .then((total) => {
        document.getElementById("visitorUniqueToday").textContent = total == null ? "-" : total.toLocaleString("th-TH");
      }).catch((error) => console.warn("Unique visitor counter unavailable", error));
  try {
    const result = await window.sgcuVisitorCounter?.syncDailyVisitorCount?.();
    const numericDaily = Number(result?.dailyTotal);
    const numericAllTime = Number(result?.allTimeTotal);
    if (
      !Number.isFinite(numericDaily) || numericDaily < 0 ||
      !Number.isFinite(numericAllTime) || numericAllTime < 0
    ) {
      setCounterText("-", "-");
      return;
    }
    setCounterText(
      numericDaily.toLocaleString("th-TH"),
      numericAllTime.toLocaleString("th-TH")
    );
  } catch (err) {
    setCounterText("-", "-");
    console.warn("visitor counter error - app.init.js:60", err);
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  if (window.sgcuRuntimeConfigReady) {
    if (typeof window.applyRuntimeConfigAliases === "function") {
      window.applyRuntimeConfigAliases();
    }
    window.sgcuRuntimeConfigReady
      .then(() => {
        if (typeof window.applyRuntimeConfigAliases === "function") {
          window.applyRuntimeConfigAliases();
        }
      })
      .catch(() => {
        // Runtime config failures are already reported by app.runtime-config.js.
      });
  }
  if (typeof window.syncManagementLinks === "function") {
    window.syncManagementLinks(document);
  }
  if (typeof window.syncManagementPanels === "function") {
    window.syncManagementPanels();
  }

  // ===== 1) เก็บ DOM element ที่ใช้ซ้ำ =====
  yearSelect = document.getElementById("yearSelect");
  orgTypeSelect = document.getElementById("orgTypeSelect");
  orgSelect = document.getElementById("orgSelect");
  projectSearchInput = document.getElementById("projectSearchInput");
  projectSearchClearBtn = document.getElementById("projectSearchClear");
  totalProjectsEl = document.getElementById("totalProjects");
  pendingProjectsEl = document.getElementById("pendingProjects");
  approvedProjectsEl = document.getElementById("approvedProjects");
  closedProjectsEl = document.getElementById("closedProjects");
  totalBudgetEl = document.getElementById("totalBudget");
  tableBodyEl = document.getElementById("projectTableBody");
  tableCaptionEl = document.getElementById("tableCaption");
  projectModalEl = document.getElementById("projectModal");
  projectModalTitleEl = document.getElementById("projectModalTitle");
  projectModalTitleBadgeEl = document.getElementById("projectModalTitleBadge");
  projectModalHeaderRowEl = document.getElementById("projectModalHeaderRow");
  projectModalBodyEl = document.getElementById("projectModalBody");
  projectModalCloseEl = document.getElementById("projectModalClose");
  pdfRootEl = document.getElementById("pdfRoot");
  budgetChartSkeletonEl = document.getElementById("budgetChartSkeleton");
  statusPieSkeletonEl = document.getElementById("statusPieSkeleton");
  projectTableSkeletonEl = document.getElementById("projectTableSkeleton");
  calendarSkeletonEl = document.getElementById("calendarSkeleton");
  orgStructureSkeletonEl = document.getElementById("orgStructureSkeleton");
  loginBtnEl = document.getElementById("loginBtn");
  logoutBtnEl = document.getElementById("logoutBtn");
  mobileLogoutBtnEl = document.getElementById("mobileLogoutBtn");
  userInfoEl = document.getElementById("userInfo");
  loginPageGoogleBtnEl = document.getElementById("loginPageGoogleBtn");
  loginPageLogoutBtnEl = document.getElementById("loginPageLogoutBtn");
  loginPageStatusEl = document.getElementById("loginPageStatus");
  staffModeToggleEl = document.getElementById("staffModeToggle");
  staffModeBtns = Array.from(document.querySelectorAll("[data-staff-mode]"));
  navLinksAll = Array.from(document.querySelectorAll("header nav a[data-visible], .staff-manage-page a[data-visible]"));
  viewToggleBtns = Array.from(document.querySelectorAll(".view-toggle-btn"));
  
  newsListEl        = document.getElementById("newsList");
  newsModalEl       = document.getElementById("newsModal");
  newsModalTitleEl  = document.getElementById("newsModalTitle");
  newsModalBodyEl   = document.getElementById("newsModalBody");
  newsModalCloseEl  = document.getElementById("newsModalClose");
  homeNewsSkeletonEl = document.getElementById("homeNewsSkeleton");
  newsListSkeletonEl = document.getElementById("newsListSkeleton");

  downloadSkeletonEl = document.getElementById("downloadSkeleton");
  kpiOnTimeEl = document.getElementById("kpiOnTime");
  kpiOnTimeCaptionEl = document.getElementById("kpiOnTimeCaption");
  kpiBudgetUsageEl = document.getElementById("kpiBudgetUsage");
  kpiBudgetUsageCaptionEl = document.getElementById("kpiBudgetUsageCaption");
  kpiClosedProjectsEl = document.getElementById("kpiClosedProjects");
  kpiClosedProjectsCaptionEl = document.getElementById("kpiClosedProjectsCaption");
  kpiMonthlyCaptionEl = document.getElementById("kpiMonthlyCaption");
  kpiOnTimeBarEl = document.getElementById("kpiOnTimeBar");
  kpiBudgetUsageBarEl = document.getElementById("kpiBudgetUsageBar");
  kpiClosedProjectsBarEl = document.getElementById("kpiClosedProjectsBar");
  kpiOnTimeStaffEl = document.getElementById("kpiOnTimeStaff");
  kpiOnTimeCaptionStaffEl = document.getElementById("kpiOnTimeCaptionStaff");
  kpiBudgetUsageStaffEl = document.getElementById("kpiBudgetUsageStaff");
  kpiBudgetUsageCaptionStaffEl = document.getElementById("kpiBudgetUsageCaptionStaff");
  kpiClosedProjectsStaffEl = document.getElementById("kpiClosedProjectsStaff");
  kpiClosedProjectsCaptionStaffEl = document.getElementById("kpiClosedProjectsCaptionStaff");
  homeHeatmapEl = document.getElementById("homeHeatmap");
  homeHeatmapMonthsEl = document.getElementById("homeHeatmapMonths");
  appAlertEl = document.getElementById("appAlert");
  appAlertTextEl = document.getElementById("appAlertText");
  appAlertRetryEl = document.getElementById("appAlertRetry");
  projectsLastUpdatedEl = document.getElementById("projectsLastUpdated");
  projectsLastUpdatedStaffEl = document.getElementById("projectsLastUpdatedStaff");
  projectsLastUpdatedDashboardStaffEl = document.getElementById("projectsLastUpdatedDashboardStaff");
  const appLoaderEl = document.getElementById("appLoader");
  const appLoaderPercentEl = document.getElementById("appLoaderPercent");
  const appLoaderBarEl = document.getElementById("appLoaderBar");
  const appLoaderDetailEl = document.getElementById("appLoaderDetail");
  const appLoaderStepEls = Array.from(document.querySelectorAll("[data-loader-step]"));
  appLoaderErrorEl = document.getElementById("appLoaderError");
  appLoaderErrorTextEl = document.getElementById("appLoaderErrorText");
  appLoaderRetryEl = document.getElementById("appLoaderRetry");
  scheduleIdleTask(() => runBackgroundTask(initDailyVisitorCounter, "visitors"));
  const loaderStepLabels = {
    system: "กำลังเตรียมระบบเว็บไซต์",
    data: "กำลังโหลดข้อมูล",
    auth: "กำลังตรวจสอบการเข้าสู่ระบบ"
  };

  const hasLoaderUi = Boolean(appLoaderEl);
  const loaderStepKeys = Object.keys(loaderStepLabels);
  const loaderStepProgress = new Map();
  let initialAuthStateReceived = false;
  let resolveLoaderReady;
  const loaderReadyPromise = new Promise((resolve) => { resolveLoaderReady = resolve; });
  let loaderWaitTimer = null;

  const syncLoaderStepUi = (activeKey = "") => {
    if (!hasLoaderUi) return;
    const values = Array.from(loaderStepProgress.values());
    const complete = values.length > 0 && values.every((value) => value >= 1);
    const percent = values.length
      ? (complete ? 100 : Math.min(99, Math.floor(values.reduce((sum, value) => sum + value, 0) / values.length * 100)))
      : 0;
    if (appLoaderPercentEl) appLoaderPercentEl.textContent = String(percent);
    if (appLoaderBarEl) appLoaderBarEl.style.width = `${percent}%`;
    if (complete) resolveLoaderReady();
    const nextActiveKey =
      activeKey ||
      loaderStepKeys.find((key) => (loaderStepProgress.get(key) || 0) < 1) ||
      "";
    if (appLoaderDetailEl) {
      appLoaderDetailEl.textContent = nextActiveKey
        ? loaderStepLabels[nextActiveKey] || "กำลังเตรียมข้อมูล"
        : "เตรียมข้อมูลเรียบร้อย";
    }
    appLoaderStepEls.forEach((el) => {
      const key = el.dataset.loaderStep || "";
      const progress = loaderStepProgress.get(key) || 0;
      el.classList.toggle("is-complete", progress >= 1);
      el.classList.toggle("is-active", key === nextActiveKey && progress < 1);
    });
  };

  const configureLoaderForInitialPage = () => {
    if (!hasLoaderUi) return;
    loaderStepKeys.forEach((key) => loaderStepProgress.set(key, key === "auth" && initialAuthStateReceived ? 1 : 0));
    syncLoaderStepUi();
    loaderWaitTimer = window.setTimeout(() => {
      if (appLoaderErrorTextEl) appLoaderErrorTextEl.textContent = "การโหลดใช้เวลานานกว่าปกติ กรุณารอสักครู่หรือลองโหลดใหม่";
      if (appLoaderErrorEl) appLoaderErrorEl.hidden = false;
    }, 15000);
  };

  updateLoaderProgress = (key, value) => {
    if (!hasLoaderUi || !loaderStepProgress.has(key)) return;
    const current = loaderStepProgress.get(key) || 0;
    const next = Math.max(current, Math.min(1, value));
    loaderStepProgress.set(key, next);
    syncLoaderStepUi(next < 1 ? key : "");
  };

  markLoaderStep = (key) => {
    updateLoaderProgress(key, 1);
  };

  // Auth can resolve before the initial page is configured. Preserve that result
  // and complete this step for both signed-in users and signed-out visitors.
  const onInitialLoaderAuthState = () => {
    initialAuthStateReceived = true;
    if (typeof markLoaderStep === "function") markLoaderStep("auth");
  };
  window.addEventListener("sgcu:auth-state", onInitialLoaderAuthState, { once: true });

  if (appAlertRetryEl) {
    appAlertRetryEl.addEventListener("click", () => window.location.reload());
  }
  if (appLoaderRetryEl) {
    appLoaderRetryEl.addEventListener("click", () => window.location.reload());
  }
  updateAppAlert();
  runHeroSubtitleTyping();

  projectStatusContexts = {
    public: buildProjectStatusContext("", "public"),
    staff: buildProjectStatusContext("Staff", "staff")
  };
  setActiveProjectStatusContext("public");

  initAuthUI();
  updateNavVisibility(false);
  toggleProjectStatusAccess(false, "public");
  toggleProjectStatusAccess(false, "staff");
  staffModeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      setStaffViewMode(btn.dataset.staffMode);
    });
  });
  if (staffModeToggleEl) {
    staffModeToggleEl.style.display = "none";
  }

  const resolveCurrentAcademicYearBE = () => {
    if (typeof getCurrentAcademicYearBE === "function") {
      return getCurrentAcademicYearBE();
    }

    const now = new Date();
    const yearCE = now.getFullYear();
    const month = now.getMonth() + 1;
    const academicYearCE = month >= 6 ? yearCE : yearCE - 1;
    return String(academicYearCE + 543);
  };
  const aboutTeamLabel = (() => {
    const academicYearBE = Number(resolveCurrentAcademicYearBE());
    if (!Number.isFinite(academicYearBE)) return "SGCU68";
    return `SGCU${String(academicYearBE).slice(-2)}`;
  })();
  const budgetTeamLabel = document.getElementById("aboutBudgetTeamLabel");
  if (budgetTeamLabel) budgetTeamLabel.textContent = aboutTeamLabel;

  // ===== 4) ระบบสลับหน้าแบบ SPA =====
  const navLinks = document.querySelectorAll("header nav a[data-page], .staff-manage-page a[data-page]");
  const pageViews = document.querySelectorAll(".page-view");
  const staffBreadcrumbs = {
    "account-work": ["บัญชีของฉัน", "งานและคำขอ"],
    "dashboard-staff": ["โครงการ", "ภาพรวมโครงการ"],
    "project-live-staff": ["โครงการ", "จัดการโครงการ"],
    "treasurer-handover-staff": ["บัญชีของฉัน", "คู่มือ เหรัญญิก อบจ."],
    "system-data-staff": ["จัดการ", "ดูแลระบบ", "ตรวจความพร้อมของระบบ"],
    "activity-log-staff": ["จัดการ", "ดูแลระบบ", "ดูประวัติการทำรายการ"],
    "visitor-stats-staff": ["จัดการ", "ดูแลระบบ", "ดูสถิติการเข้าใช้งาน"],
    "budget-approval-staff": ["คำขอ", "คำของบประมาณ"],
    "borrow-assets-staff": ["คำขอ", "ยืม-คืนพัสดุ"],
    "meeting-room-staff": ["คำขอ", "ห้องประชุม"],
    "staff-approval": ["จัดการ", "ผู้ใช้งานและสิทธิ์", "จัดการสตาฟและคำขอ"],
    "system-admin-staff": ["จัดการ", "ดูแลระบบ", "จัดการผู้ดูแลระบบ"],
    "retention-admin-staff": ["จัดการ", "ดูแลระบบ", "จัดการระยะเก็บข้อมูล"],
    "staff-directory-staff": ["จัดการ", "ผู้ใช้งานและสิทธิ์", "จัดการทำเนียบรุ่น"],
    "staff-temporary-access-staff": ["จัดการ", "ผู้ใช้งานและสิทธิ์", "อนุมัติสิทธิ์ชั่วคราว"],
    "org-representative-approval-staff": ["จัดการ", "ผู้ใช้งานและสิทธิ์", "จัดการตัวแทนและทะเบียนองค์กร"],
    "content-management-staff": ["จัดการ", "เนื้อหาเว็บไซต์"],
    "content-news-staff": ["จัดการ", "เนื้อหาเว็บไซต์", "จัดการประกาศ"],
    "content-documents-staff": ["จัดการ", "เนื้อหาเว็บไซต์", "จัดการเอกสารการเงิน"]
  };
  const initStaffBreadcrumbs = () => {
    Object.entries(staffBreadcrumbs).forEach(([pageName, labels]) => {
      const pageEl = document.querySelector(`.page-view[data-page="${pageName}"] > .page`);
      if (!pageEl || pageEl.querySelector(":scope > .staff-breadcrumb")) return;

      const breadcrumb = document.createElement("nav");
      breadcrumb.className = "staff-breadcrumb";
      breadcrumb.setAttribute("aria-label", "เส้นทางนำทาง");

      const list = document.createElement("ol");
      labels.forEach((label, index) => {
        const item = document.createElement("li");
        const parentPage = index === 0 ? { "จัดการ": "staff-manage", "บัญชีของฉัน": "login" }[label] : null;
        if (parentPage) {
          breadcrumb.classList.add("has-mobile-back");
          const link = document.createElement("a");
          link.href = `#${parentPage}`;
          link.textContent = label;
          item.appendChild(link);
        } else {
          item.textContent = label;
        }
        if (index === labels.length - 1) item.setAttribute("aria-current", "page");
        list.appendChild(item);
      });
      breadcrumb.appendChild(list);
      pageEl.prepend(breadcrumb);
    });
  };
  initStaffBreadcrumbs();
  const initHandoverDirectory = () => {
    const pageEl = document.querySelector('.page-view[data-page="treasurer-handover-staff"]');
    if (!pageEl || pageEl.dataset.handoverDirectoryReady === "true") return;

    const floatingNav = pageEl.querySelector(".handover-floating-nav");
    if (floatingNav) document.body.appendChild(floatingNav);
    const commonGuide = pageEl.querySelector(".handover-common-guide");
    const treasurerGuide = pageEl.querySelector('.handover-treasurer-guide[data-handover-panel="treasurer"]');
    pageEl.querySelectorAll('[data-handover-audience="shared"]').forEach((section) => {
      commonGuide?.appendChild(section);
      section.hidden = false;
    });
    pageEl.querySelectorAll('[data-handover-audience="treasurer"]').forEach((section) => {
      treasurerGuide?.appendChild(section);
      section.hidden = false;
    });

    const buttons = Array.from(pageEl.querySelectorAll("[data-handover-view]"));
    const panels = Array.from(pageEl.querySelectorAll("[data-handover-panel]"));
    const departmentNav = pageEl.querySelector(".handover-global-toc");
    const directoryMenu = departmentNav?.querySelector("[data-handover-directory-menu]");
    const treasurerMenu = departmentNav?.querySelector("[data-handover-treasurer-menu]");
    const treasurerMenuButtons = Array.from(departmentNav?.querySelectorAll("[data-handover-target]") || []);
    let treasurerMenuSyncFrame = 0;
    let activeTreasurerTargetId = "";
    const revealHandoverButton = (button) => {
      if (!button || !departmentNav || departmentNav.scrollWidth <= departmentNav.clientWidth) return;
      const bounds = departmentNav.getBoundingClientRect();
      const item = button.getBoundingClientRect();
      const delta = item.left < bounds.left + 8 ? item.left - bounds.left - 8
        : Math.max(0, item.right - bounds.right + 8);
      if (delta) departmentNav.scrollBy({
        left: delta, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
      });
    };
    const showDirectoryMenu = () => {
      if (directoryMenu) directoryMenu.hidden = false;
      if (treasurerMenu) treasurerMenu.hidden = true;
      departmentNav?.setAttribute("aria-label", "เลือกคู่มือเฉพาะฝ่าย");
      revealHandoverButton(directoryMenu?.querySelector(".is-active"));
    };
    const showTreasurerMenu = () => {
      if (directoryMenu) directoryMenu.hidden = true;
      if (treasurerMenu) treasurerMenu.hidden = false;
      departmentNav?.setAttribute("aria-label", "เลือกหัวข้อฝ่ายเหรัญญิก");
      requestAnimationFrame(() => updateTreasurerMenuFromScroll());
    };
    const showView = (view) => {
      const nextView = buttons.some((button) => button.dataset.handoverView === view) ? view : "treasurer";
      buttons.forEach((button) => {
        const isActive = button.dataset.handoverView === nextView;
        button.classList.toggle("is-active", isActive);
        button.setAttribute("aria-selected", String(isActive));
        if (button.dataset.handoverView === "treasurer") {
          button.title = isActive
            ? "กดอีกครั้งเพื่อเปิดเมนูย่อยฝ่ายเหรัญญิก"
            : "เปิดคู่มือฝ่ายเหรัญญิก";
        }
      });
      panels.forEach((panel) => {
        panel.hidden = panel.dataset.handoverPanel !== nextView;
      });
      pageEl.dataset.handoverActiveView = nextView;
    };
    const scrollHandoverTargetToTop = (target) => {
      if (!target || !departmentNav) return;
      const stickyTop = parseFloat(getComputedStyle(departmentNav).top) || 0;
      sectionNavigation.go(target, stickyTop + departmentNav.offsetHeight + 18);
    };
    const scrollDepartmentToTop = (view) => {
      scrollHandoverTargetToTop(panels.find(panel => panel.dataset.handoverPanel === view));
    };
    const setActiveTreasurerMenuItem = (targetId) => {
      if (!targetId || targetId === activeTreasurerTargetId) return;
      activeTreasurerTargetId = targetId;
      treasurerMenuButtons.forEach((button) => {
        const isActive = button.dataset.handoverTarget === targetId;
        button.classList.toggle("is-active", isActive);
        if (isActive) {
          button.setAttribute("aria-current", "location");
          revealHandoverButton(button);
        }
        else button.removeAttribute("aria-current");
      });
    };
    const updateTreasurerMenuFromScroll = () => {
      if (sectionNavigation.moving || !departmentNav || treasurerMenu?.hidden || pageEl.dataset.handoverActiveView !== "treasurer") return;
      const stickyTop = Number.parseFloat(window.getComputedStyle(departmentNav).top) || 84;
      const threshold = stickyTop + departmentNav.getBoundingClientRect().height + 24;
      let currentTargetId = treasurerMenuButtons[0]?.dataset.handoverTarget || "";
      treasurerMenuButtons.forEach((button) => {
        const target = pageEl.querySelector(`#${button.dataset.handoverTarget}`);
        if (target && target.getBoundingClientRect().top <= threshold) {
          currentTargetId = button.dataset.handoverTarget || currentTargetId;
        }
      });
      setActiveTreasurerMenuItem(currentTargetId);
    };
    const requestTreasurerMenuSync = () => {
      if (treasurerMenuSyncFrame) return;
      treasurerMenuSyncFrame = requestAnimationFrame(() => {
        treasurerMenuSyncFrame = 0;
        updateTreasurerMenuFromScroll();
      });
    };

    commonGuide?.addEventListener("toggle", () => {
      if (commonGuide.open) return;
      const activeView = pageEl.dataset.handoverActiveView || "treasurer";
      requestAnimationFrame(() => {
        requestAnimationFrame(() => scrollDepartmentToTop(activeView));
      });
    });

    buttons.forEach((button) => {
      button.addEventListener("click", () => {
        const view = button.dataset.handoverView || "treasurer";
        const isCurrentView = pageEl.dataset.handoverActiveView === view;
        if (view === "treasurer" && isCurrentView) {
          showTreasurerMenu();
          return;
        }
        showView(view);
        scrollDepartmentToTop(view);
      });
    });
    departmentNav?.querySelector("[data-handover-directory-back]")?.addEventListener("click", showDirectoryMenu);
    treasurerMenuButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const target = pageEl.querySelector(`#${button.dataset.handoverTarget}`);
        setActiveTreasurerMenuItem(button.dataset.handoverTarget || "");
        scrollHandoverTargetToTop(target);
      });
    });
    const skipCommonButton = floatingNav?.querySelector("[data-handover-skip-common]");
    const backTopButton = floatingNav?.querySelector("[data-handover-back-top]");
    const updateHandoverFloatingNav = () => {
      if (!floatingNav || !departmentNav || !skipCommonButton || !backTopButton) return;
      const isHandoverPageActive = pageEl.classList.contains("active");
      floatingNav.hidden = !isHandoverPageActive;
      if (!isHandoverPageActive) return;
      const switchPoint = Math.min(window.innerHeight * 0.55, 520);
      const hasReachedDepartmentGuides = departmentNav.getBoundingClientRect().top <= switchPoint;
      skipCommonButton.hidden = hasReachedDepartmentGuides;
      backTopButton.hidden = !hasReachedDepartmentGuides;
    };
    skipCommonButton?.addEventListener("click", () => {
      departmentNav?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
    });
    backTopButton?.addEventListener("click", () => {
      pageEl.querySelector(".handover-directory-header")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
    });
    pageEl.querySelector("[data-fundraising-script-link]")?.addEventListener("click", () => {
      pageEl.querySelector("#fundraising-contact-script")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
    });
    window.addEventListener("scroll", updateHandoverFloatingNav, { passive: true });
    window.addEventListener("scroll", requestTreasurerMenuSync, { passive: true });
    window.addEventListener("resize", updateHandoverFloatingNav);
    window.addEventListener("resize", requestTreasurerMenuSync);
    window.addEventListener("sgcu:page-active", updateHandoverFloatingNav);
    window.addEventListener("sgcu:page-active", requestTreasurerMenuSync);
    pageEl.dataset.handoverDirectoryReady = "true";
    showDirectoryMenu();
    showView("treasurer");
    updateHandoverFloatingNav();
  };
  initHandoverDirectory();
  const mainContainerEl = document.querySelector("main.main");
  const mobileBottomNav = document.querySelector(".mobile-bottom-nav");
  let mobileBottomNavSyncFrame = 0;
  let currentPage = null;
  let pendingConsentPage = null;
  let consentAuthIdentity = { uid: "", email: "" };
  const globalConsentVersion = "v4";
  const globalPrivacyVersion = "v4";
  const globalConsentKeyPrefix = `globalServiceConsent-${globalConsentVersion}-privacy-${globalPrivacyVersion}`;
  const globalConsentPersistentKeyPrefix = `globalServiceConsent-persistent-${globalConsentVersion}-privacy-${globalPrivacyVersion}`;
  const consentRequiredPages = new Set(Array.from(pageViews, (section) => section.dataset.page)
    .filter((page) => page && !["home", "about", "news", "login"].includes(page)));
  const profileGateExemptPages = new Set(["login"]);
  const globalConsentModal = document.getElementById("globalConsentModal");
  const globalConsentConfirm = document.getElementById("globalConsentConfirm");
  const globalConsentCancel = document.getElementById("globalConsentCancel");
  const globalConsentClose = document.getElementById("globalConsentClose");
  const globalConsentRules = document.getElementById("globalConsentRules");
  const globalPrivacyAcknowledged = document.getElementById("globalPrivacyAcknowledged");
  const globalConsentMessage = document.getElementById("globalConsentMessage");
  let consentBusy = false;
  let consentReadOnly = false;
  const loginViewConsentBtn = document.getElementById("loginViewConsentBtn");
  const getConsentStore = () => window.sgcuFirestore || {};
  const remoteConsentCollection = globalThis.sgcuPeopleLayout?.collection("userProfiles") || "userProfiles";
  let remoteConsentSyncPromise = null;
  let remoteConsentSyncedUid = "";
  const featureLoader = window.sgcuFeatureLoader || null;
  const ensurePageFeatureLoaded = async (page) => {
    if (!featureLoader || typeof featureLoader.ensurePageLoaded !== "function") return;
    await featureLoader.ensurePageLoaded(page);
  };
  const syncMobileBottomIndicator = () => {
    if (!mobileBottomNav) return;
    const expandedMenu = mobileBottomNav.querySelector('.mobile-bottom-menu[aria-expanded="true"]');
    const activeItems = Array.from(mobileBottomNav.querySelectorAll(".mobile-bottom-item.active"));
    const targetItem = [expandedMenu, ...activeItems].find((item) => {
      if (!(item instanceof HTMLElement)) return false;
      const rect = item.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });

    if (!(targetItem instanceof HTMLElement)) {
      mobileBottomNav.style.setProperty("--mobile-bottom-indicator-opacity", "0");
      return;
    }

    const navRect = mobileBottomNav.getBoundingClientRect();
    const itemRect = targetItem.getBoundingClientRect();
    mobileBottomNav.style.setProperty("--mobile-bottom-indicator-x", `${itemRect.left - navRect.left}px`);
    mobileBottomNav.style.setProperty("--mobile-bottom-indicator-w", `${itemRect.width}px`);
    mobileBottomNav.style.setProperty("--mobile-bottom-indicator-opacity", "1");
  };
  const scheduleMobileBottomIndicatorSync = () => {
    if (!mobileBottomNav || mobileBottomNavSyncFrame) return;
    mobileBottomNavSyncFrame = requestAnimationFrame(() => {
      mobileBottomNavSyncFrame = 0;
      syncMobileBottomIndicator();
    });
  };
  const prefetchFeatureScriptsInIdle = () => {
    if (!featureLoader || typeof featureLoader.prefetchInIdle !== "function") return;
    featureLoader.prefetchInIdle(currentPage || "");
  };
  const runFeatureTask = async (page, taskName) => {
    await ensurePageFeatureLoaded(page);
    const fn = window[taskName];
    if (typeof fn === "function") {
      await fn();
    }
  };
  const getLoginProfileGateState = () => {
    const state = window.sgcuLoginProfileState || {};
    return {
      isAuthenticated: Boolean(state.isAuthenticated || isUserAuthenticated),
      isComplete: state.isComplete !== false,
      isLoading: Boolean(state.isLoading),
      message: (state.message || "กรุณากรอกและบันทึกข้อมูลบัญชีผู้ใช้ให้เรียบร้อยก่อนใช้งานส่วนอื่น").toString()
    };
  };
  const shouldBlockForIncompleteLoginProfile = (page) => {
    if (profileGateExemptPages.has(page)) return false;
    const state = getLoginProfileGateState();
    return Boolean(state.isAuthenticated && !state.isLoading && !state.isComplete);
  };
  const showLoginProfileGateMessage = () => {
    const state = getLoginProfileGateState();
    if (!state.isAuthenticated || state.isComplete || state.isLoading) return;
    const statusEl = document.getElementById("loginProfileStatus");
    if (statusEl) {
      if (statusEl.dataset.kind === "warning") return;
      statusEl.textContent = state.isLoading
        ? "กำลังตรวจสอบข้อมูลบัญชีผู้ใช้ กรุณากรอกและบันทึกข้อมูลให้ครบก่อนใช้งานส่วนอื่น"
        : state.message;
      statusEl.style.color = "#b91c1c";
      statusEl.dataset.kind = "notice";
    }
  };
  const isElementVisible = (el) => {
    if (!(el instanceof HTMLElement)) return false;
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden" && el.getClientRects().length > 0;
  };
  const getFirstIncompleteLoginProfileField = () => {
    const form = document.getElementById("loginProfileForm");
    if (!form) return null;
    const fields = Array.from(form.querySelectorAll("input, select, textarea"))
      .filter((field) => field instanceof HTMLElement && !field.disabled && isElementVisible(field));
    const invalidRequired = fields.find((field) => {
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return false;
      if (!field.required) return false;
      return typeof field.checkValidity === "function" && !field.checkValidity();
    });
    if (invalidRequired instanceof HTMLElement) return invalidRequired;

    const studentFieldsEl = document.getElementById("loginProfileStudentFields");
    const studentIdEl = document.getElementById("loginProfileStudentId");
    const facultyEl = document.getElementById("loginProfileFaculty");
    const yearEl = document.getElementById("loginProfileYear");
    const isStudentProfile = isElementVisible(studentFieldsEl);
    const missingStudentMeta =
      isStudentProfile &&
      (
        !(facultyEl?.value || "").toString().trim() ||
        !(yearEl?.value || "").toString().trim()
      );
    if (missingStudentMeta && studentIdEl instanceof HTMLElement && isElementVisible(studentIdEl)) {
      return studentIdEl;
    }

    return fields.find((field) => field instanceof HTMLElement) || null;
  };
  const getVisibleViewportBounds = () => {
    const viewportHeight = window.visualViewport?.height || window.innerHeight || document.documentElement.clientHeight || 0;
    const headerEl = document.querySelector(".site-header");
    const bottomNavEl = document.querySelector(".mobile-bottom-nav");
    const headerHeight = isElementVisible(headerEl) ? headerEl.getBoundingClientRect().height : 0;
    const bottomNavHeight = isElementVisible(bottomNavEl) ? bottomNavEl.getBoundingClientRect().height : 0;
    const top = headerHeight + 12;
    const bottom = Math.max(top + 120, viewportHeight - bottomNavHeight - 12);
    return { top, bottom, height: Math.max(120, bottom - top) };
  };
  const getScrollTargetForLoginProfileField = (field) => {
    if (!(field instanceof HTMLElement)) return document.getElementById("loginProfileCard");
    const bounds = getVisibleViewportBounds();
    const candidates = [
      document.getElementById("loginProfileCard"),
      field.closest(".login-profile-block"),
      field.closest(".borrow-form-row"),
      field.closest(".borrow-form-field"),
      field
    ].filter((candidate) => candidate instanceof HTMLElement && isElementVisible(candidate));
    const largestFitting = candidates.find((candidate) => candidate.getBoundingClientRect().height <= bounds.height);
    return largestFitting || candidates[candidates.length - 1] || field;
  };
  const scrollElementIntoBalancedView = (element) => {
    if (!(element instanceof HTMLElement)) return;
    const bounds = getVisibleViewportBounds();
    const rect = element.getBoundingClientRect();
    const targetTopInViewport = rect.height > bounds.height
      ? bounds.top
      : bounds.top + ((bounds.height - rect.height) / 2);
    const nextTop = Math.max(0, window.scrollY + rect.top - targetTopInViewport);
    window.scrollTo({ top: nextTop, left: 0, behavior: "smooth" });
  };
  const scrollLoginProfileGateTargetIntoView = () => {
    window.requestAnimationFrame(() => {
      const alignTarget = () => {
        const field = getFirstIncompleteLoginProfileField();
        const scrollTarget = getScrollTargetForLoginProfileField(field) || document.getElementById("loginProfileCard");
        if (scrollTarget instanceof HTMLElement) {
          scrollElementIntoBalancedView(scrollTarget);
        }
        if (field instanceof HTMLElement && typeof field.focus === "function") {
          field.focus({ preventScroll: true });
        }
      };
      window.setTimeout(alignTarget, 80);
      window.setTimeout(alignTarget, 520);
    });
  };
  const replaceHashWithLogin = () => {
    if (history.replaceState) {
      history.replaceState(null, "", "#login");
    } else {
      window.location.hash = "#login";
    }
  };

  const finishProjectStatusPageLoad = async (page) => {
    if (page === "project-status") {
      if (typeof ensureProjectStatusChartsReady === "function") {
        await ensureProjectStatusChartsReady("public");
      } else {
        ensureProjectStatusInitialized("public");
      }
      refreshProjectStatus("public");
    } else {
      if (typeof ensureProjectStatusChartsReady === "function") {
        await ensureProjectStatusChartsReady("staff");
      } else {
        ensureProjectStatusInitialized("staff");
      }
      refreshProjectStatus("staff");
    }
    if (typeof window.syncProjectMobileActionBar === "function") {
      window.syncProjectMobileActionBar();
    }
    if (typeof window.syncDashboardMobileActionBar === "function") {
      window.syncDashboardMobileActionBar();
    }
    window.sgcuScheduleVisibleChartsRefresh?.(page);
  };

  const loadProjectStatusPageData = async (page) => {
    await ensureProjectDataLoaded();
    const activePage = document.querySelector(".page-view.active")?.dataset.page || "";
    if (activePage !== page) return;
    await finishProjectStatusPageLoad(page);
  };

  const scrollPageToTop = (page, behavior = "smooth") => {
    if (mainContainerEl instanceof HTMLElement) {
      mainContainerEl.scrollTo({ top: 0, left: 0, behavior });
    }

    window.scrollTo({ top: 0, left: 0, behavior });
  };

  // ===== 2) โหลดข้อมูลหน้าแรกแบบ background หลัง route แรกพร้อมใช้งาน =====

  const getConsentSubjects = () => {
    const user = window.sgcuAuth?.auth?.currentUser || null;
    const uidFromEvent = (consentAuthIdentity?.uid || "").toString().trim();
    const emailFromEvent = (consentAuthIdentity?.email || "").toString().trim().toLowerCase();
    const uidFromAuth = (user?.uid || "").toString().trim();
    const emailFromAuth = (user?.email || "").toString().trim().toLowerCase();
    const subjects = [];
    if (uidFromEvent) subjects.push(`uid:${uidFromEvent}`);
    if (uidFromAuth && uidFromAuth !== uidFromEvent) subjects.push(`uid:${uidFromAuth}`);
    if (emailFromEvent) subjects.push(`email:${emailFromEvent}`);
    if (emailFromAuth && emailFromAuth !== emailFromEvent) subjects.push(`email:${emailFromAuth}`);
    if (!subjects.length) subjects.push("anonymous");
    return subjects;
  };

  const hasGlobalConsent = () => {
    const subjects = getConsentSubjects();
    const sessionKeys = subjects.map((subject) => `${globalConsentKeyPrefix}:${subject}`);
    const persistentKeys = subjects.map((subject) => `${globalConsentPersistentKeyPrefix}:${subject}`);
    const acceptedInSession =
      Boolean(window.sessionStorage) &&
      sessionKeys.some((key) => sessionStorage.getItem(key) === "accepted");
    const acceptedPersisted =
      Boolean(window.localStorage) &&
      persistentKeys.some((key) => localStorage.getItem(key) === "accepted");

    // If consent is already present in any key, sync it across current user keys.
    if (!acceptedInSession && acceptedPersisted && window.sessionStorage) {
      sessionKeys.forEach((key) => sessionStorage.setItem(key, "accepted"));
    }
    if (!acceptedPersisted && acceptedInSession && window.localStorage) {
      persistentKeys.forEach((key) => localStorage.setItem(key, "accepted"));
    }

    return Boolean(acceptedInSession || acceptedPersisted);
  };

  const isConsentCheckReady = () => {
    const user = window.sgcuAuth?.auth?.currentUser || null;
    const hasEventIdentity =
      Boolean((consentAuthIdentity?.uid || "").toString().trim()) ||
      Boolean((consentAuthIdentity?.email || "").toString().trim());
    return Boolean(user || hasEventIdentity);
  };

  const writeGlobalConsentAccepted = () => {
    const subjects = getConsentSubjects();
    const sessionKeys = subjects.map((subject) => `${globalConsentKeyPrefix}:${subject}`);
    const persistentKeys = subjects.map((subject) => `${globalConsentPersistentKeyPrefix}:${subject}`);
    if (window.sessionStorage) {
      sessionKeys.forEach((key) => sessionStorage.setItem(key, "accepted"));
    }
    if (window.localStorage) {
      persistentKeys.forEach((key) => localStorage.setItem(key, "accepted"));
    }
  };

  const canUseRemoteConsentStore = () => {
    const consentStore = getConsentStore();
    return !!(
      consentStore.db &&
      consentStore.doc &&
      consentStore.getDoc &&
      consentStore.setDoc &&
      consentStore.serverTimestamp
    );
  };

  const getConsentUid = () => {
    const currentUid = (window.sgcuAuth?.auth?.currentUser?.uid || "").toString().trim();
    if (currentUid) return currentUid;
    return (consentAuthIdentity?.uid || "").toString().trim();
  };

  const buildRemoteConsentRef = () => {
    if (!canUseRemoteConsentStore()) return null;
    const uid = getConsentUid();
    if (!uid) return null;
    const consentStore = getConsentStore();
    return consentStore.doc(consentStore.db, remoteConsentCollection, uid);
  };

  const syncRemoteConsentToLocal = async () => {
    const uid = getConsentUid();
    if (!uid || !canUseRemoteConsentStore()) return false;
    if (remoteConsentSyncedUid === uid && remoteConsentSyncPromise) {
      return remoteConsentSyncPromise;
    }

    remoteConsentSyncedUid = uid;
    remoteConsentSyncPromise = (async () => {
      try {
        const ref = buildRemoteConsentRef();
        if (!ref) return false;
        const snap = await getConsentStore().getDoc(ref);
        if (!snap?.exists()) return false;
        const data = snap.data() || {};
        const accepted = data.globalServiceConsentAccepted === true;
        const version = (data.globalServiceConsentVersion || "").toString().trim();
        if (accepted && version === globalConsentVersion &&
            data.privacyNoticeAcknowledged === true && data.privacyNoticeVersion === globalPrivacyVersion) {
          writeGlobalConsentAccepted();
          return true;
        }
        return false;
      } catch (_) {
        return false;
      }
    })();

    return remoteConsentSyncPromise;
  };

  const writeRemoteConsentAccepted = async () => {
    const user = window.sgcuAuth?.auth?.currentUser;
    if (!user?.uid || !user?.email) throw Object.assign(new Error("Consent account unavailable"), { code: "consent/account-unavailable" });
    const ref = buildRemoteConsentRef();
    if (!ref) throw Object.assign(new Error("Consent store unavailable"), { code: "consent/store-unavailable" });
    const consentStore = getConsentStore();
    await consentStore.setDoc(
      ref,
      {
        // Owner rules require identity even when this is the first profile write.
        uid: user.uid,
        email: user.email,
        globalServiceConsentAccepted: true,
        globalServiceConsentVersion: globalConsentVersion,
        globalServiceConsentAcceptedAt: consentStore.serverTimestamp(),
        globalServiceConsentUpdatedAt: consentStore.serverTimestamp(),
        privacyNoticeAcknowledged: true,
        privacyNoticeVersion: globalPrivacyVersion,
        privacyNoticeAcknowledgedAt: consentStore.serverTimestamp()
      },
      { merge: true }
    );
  };

  const ensureGlobalConsentAccepted = async () => {
    if (hasGlobalConsent()) return true;
    await syncRemoteConsentToLocal();
    return hasGlobalConsent();
  };

  // Read-only readiness and guarded navigation for the onboarding tour.
  window.sgcuTourNavigation = {
    consentReady: () => isConsentCheckReady() && hasGlobalConsent(),
    navigate: (page) => switchPage(page),
    setMode: (mode) => {
      if (mode === "normal" || (mode === "staff" && staffAuthUser)) setStaffViewMode(mode);
    }
  };

  const updateGlobalConsentState = () => {
    if (!globalConsentConfirm || !globalConsentRules) return;
    globalConsentConfirm.disabled = consentBusy || consentReadOnly || !globalConsentRules.checked || !globalPrivacyAcknowledged?.checked;
    globalConsentRules.disabled = consentBusy || consentReadOnly;
    if (globalPrivacyAcknowledged) globalPrivacyAcknowledged.disabled = consentBusy || consentReadOnly;
    if (globalConsentCancel) globalConsentCancel.disabled = consentBusy;
    if (globalConsentClose) globalConsentClose.disabled = consentBusy;
  };

  const showGlobalConsentModal = ({ prefillAccepted = false } = {}) => {
    if (!globalConsentModal) return;
    consentReadOnly = prefillAccepted || !isConsentCheckReady();
    if (globalConsentMessage) globalConsentMessage.textContent = "";
    if (globalConsentConfirm) globalConsentConfirm.hidden = consentReadOnly;
    if (globalConsentCancel) globalConsentCancel.textContent = consentReadOnly ? "ปิด" : "ไม่ยอมรับและออกจากระบบ";
    if (globalConsentClose) globalConsentClose.setAttribute("aria-label", consentReadOnly ? "ปิด" : "ไม่ยอมรับและออกจากระบบ");
    if (globalConsentRules) globalConsentRules.checked = Boolean(prefillAccepted);
    if (globalPrivacyAcknowledged) globalPrivacyAcknowledged.checked = Boolean(prefillAccepted);
    updateGlobalConsentState();
    globalConsentModal.classList.add("show");
    globalConsentModal.setAttribute("aria-hidden", "false");
    document.body.classList.add("has-modal");
  };

  const hideGlobalConsentModal = () => {
    if (!globalConsentModal) return;
    globalConsentModal.classList.remove("show");
    globalConsentModal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("has-modal");
  };

  const consentScrollButton = document.getElementById("globalConsentScrollBottom");
  const consentScrollBody = globalConsentModal?.querySelector?.(".borrow-consent-body");
  const updateConsentScrollButton = () => {
    if (!consentScrollButton || !consentScrollBody || !consentScrollBody.clientHeight) return;
    consentScrollButton.hidden = consentScrollBody.scrollHeight - consentScrollBody.clientHeight - consentScrollBody.scrollTop <= 4;
  };
  consentScrollBody?.addEventListener("scroll", updateConsentScrollButton, { passive: true });
  if (consentScrollBody && typeof ResizeObserver !== "undefined") {
    new ResizeObserver(updateConsentScrollButton).observe(consentScrollBody);
  }
  consentScrollButton?.addEventListener("click", () => {
    const body = globalConsentModal?.querySelector(".borrow-consent-body");
    body?.scrollTo({
      top: body.scrollHeight,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
    });
  });
  if (globalConsentRules) {
    globalConsentRules.addEventListener("change", updateGlobalConsentState);
  }
  globalPrivacyAcknowledged?.addEventListener("change", updateGlobalConsentState);
  if (globalConsentConfirm) {
    globalConsentConfirm.addEventListener("click", async () => {
      if (consentBusy || consentReadOnly || !globalConsentRules?.checked || !globalPrivacyAcknowledged?.checked) return;
      const uid = getConsentUid();
      if (!uid) return;
      consentBusy = true;
      updateGlobalConsentState();
      if (globalConsentMessage) globalConsentMessage.textContent = "กำลังบันทึกการยอมรับข้อกำหนด…";
      try {
        await writeRemoteConsentAccepted();
        if (getConsentUid() !== uid) return;
        writeGlobalConsentAccepted();
        hideGlobalConsentModal();
        const target = pendingConsentPage || currentPage || "home";
        pendingConsentPage = null;
        await switchPage(target, { fromHash: true });
      } catch (error) {
        console.warn("Consent acceptance failed", error);
        if (getConsentUid() === uid && globalConsentMessage) {
          const code = typeof error?.code === "string" ? error.code : "unknown";
          globalConsentMessage.textContent = code === "consent/store-unavailable"
            ? "ระบบบันทึกยังไม่พร้อม กรุณารอสักครู่แล้วลองอีกครั้ง"
            : `บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง (${code})`;
        }
      } finally {
        consentBusy = false;
        updateGlobalConsentState();
      }
    });
  }
  const dismissGlobalConsent = async () => {
    if (consentBusy) return;
    if (consentReadOnly || !isConsentCheckReady()) {
      hideGlobalConsentModal();
      pendingConsentPage = null;
      return;
    }
    consentBusy = true;
    updateGlobalConsentState();
    try {
      await window.sgcuAuth.signOut(window.sgcuAuth.auth);
      hideGlobalConsentModal();
      pendingConsentPage = null;
      await switchPage("home", { fromHash: true });
    } catch (_) {
      if (globalConsentMessage) globalConsentMessage.textContent = "ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง";
    } finally {
      consentBusy = false;
      updateGlobalConsentState();
    }
  };
  globalConsentCancel?.addEventListener("click", dismissGlobalConsent);
  globalConsentClose?.addEventListener("click", dismissGlobalConsent);
  if (loginViewConsentBtn) {
    loginViewConsentBtn.addEventListener("click", async () => {
      pendingConsentPage = null;
      const accepted = await ensureGlobalConsentAccepted();
      showGlobalConsentModal({ prefillAccepted: accepted });
    });
  }

  window.addEventListener("sgcu:auth-state", async (event) => {
    const isAuthenticated = Boolean(event?.detail?.isAuthenticated);
    const uid = (event?.detail?.uid || "").toString().trim();
    const email = (event?.detail?.email || "").toString().trim().toLowerCase();
    if (uid && uid !== remoteConsentSyncedUid) {
      remoteConsentSyncPromise = null;
    }
    consentAuthIdentity = { uid, email };
    if (!isAuthenticated) {
      remoteConsentSyncPromise = null;
      remoteConsentSyncedUid = "";
      pendingConsentPage = null;
      hideGlobalConsentModal();
      return;
    }
    const accepted = await ensureGlobalConsentAccepted();
    if (!accepted) {
      showGlobalConsentModal();
      return;
    }
    hideGlobalConsentModal();
  });
  if (window.sgcuAuth?.auth?.currentUser) {
    const accepted = await ensureGlobalConsentAccepted();
    if (!accepted) {
      showGlobalConsentModal();
    }
  }

  let navigationRequest = 0;
  let navigationPending = false;
  const pendingPageFeatures = new Map();

  function clearPendingPageFeatures() {
    pendingPageFeatures.forEach((state, section) => {
      section.inert = state.inert;
      if (state.busy === null) section.removeAttribute("aria-busy");
      else section.setAttribute("aria-busy", state.busy);
    });
    pendingPageFeatures.clear();
  }

  function preparePageShell(page) {
    clearPendingPageFeatures();
    const section = Array.from(pageViews).find((view) => view.dataset.page === page);
    section.querySelector(".page-route-error")?.remove();
    const state = { inert: section.inert, busy: section.getAttribute("aria-busy") };
    pendingPageFeatures.set(section, state);
    section.inert = true;
    section.setAttribute("aria-busy", "true");

    // Reuse each page's own loading layout before its lazy scripts arrive.
    if (["project-status", "dashboard-staff"].includes(page) && !projectsLoaded) {
      const context = page === "project-status" ? "public" : "staff";
      setLoading(true, context);
      state.hideSkeleton = () => setLoading(false, context);
    }
    const listLoading = {
      news: ["newsList", "newsListSkeleton"],
      "financial-docs": ["downloadList", "downloadSkeleton"]
    }[page];
    if (listLoading) {
      const [listId, skeletonId] = listLoading;
      const list = document.getElementById(listId);
      const skeleton = document.getElementById(skeletonId);
      if (list && !list.childElementCount && skeleton) {
        skeleton.style.display = "grid";
        state.hideSkeleton = () => { skeleton.style.display = "none"; };
      }
    }
  }

  function showPageLoadError(page) {
    const section = Array.from(pageViews).find((view) => view.dataset.page === page);
    section.querySelector(".page-route-error")?.remove();
    pendingPageFeatures.get(section)?.hideSkeleton?.();
    const message = document.createElement("div");
    message.className = "page-route-error";
    message.setAttribute("role", "alert");
    const text = document.createElement("span");
    text.textContent = "โหลดหน้านี้ไม่สำเร็จ กรุณาลองอีกครั้ง";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "ลองอีกครั้ง";
    retry.addEventListener("click", () => void switchPage(page));
    message.appendChild(text);
    message.appendChild(retry);
    section.prepend(message);
  }

  async function switchPage(page, options = {}) {
    const targetPage = page === "project-status-staff" ? "treasurer-handover-staff" : page;
    if (!Array.from(pageViews).some((section) => section.dataset.page === targetPage)) return;
    const request = ++navigationRequest;
    navigationPending = true;
    try {
      await performPageSwitch(page, options, request);
      if (request === navigationRequest) {
        clearPendingPageFeatures();
        window.sgcuScheduleVisibleChartsRefresh?.(currentPage);
      }
    } catch (error) {
      if (request !== navigationRequest) return;
      console.error("Page failed to load", targetPage, error);
      recordLoadError("feature-loader", "ไม่สามารถโหลดหน้านี้ได้", { showRetry: true });
      showPageLoadError(targetPage);
    } finally {
      if (request === navigationRequest) {
        navigationPending = false;
        clearPendingPageFeatures();
      }
    }
  }

  async function performPageSwitch(page, { fromHash = false, bypassConsent = false } = {}, request) {
    const previousPage = currentPage;
    const targetPage = page === "project-status-staff" ? "treasurer-handover-staff" : page;
    const pageExists = Array.from(pageViews).some((section) => section.dataset.page === targetPage);
    if (!pageExists) {
      return;
    }

    if (shouldBlockForIncompleteLoginProfile(targetPage)) {
      replaceHashWithLogin();
      await switchPage("login", { fromHash: true, bypassConsent: true });
      showLoginProfileGateMessage();
      scrollLoginProfileGateTargetIntoView();
      return;
    }

    // Route guard: กันการเข้าหน้า protected/staff ผ่าน hash โดยตรง
    if (!isNavPageVisible(targetPage)) {
      const preferredPage = getPreferredPageForState(isUserAuthenticated);
      const targetRequiresAuth = navLinksAll.some(
        (link) => link.dataset.page === targetPage && ["protected", "authenticated"].includes(link.dataset.visible)
      );
      const fallbackCandidates = isUserAuthenticated
        ? [
            currentPage,
            preferredPage,
            "home",
            "dashboard-staff",
            "system-data-staff",
            "project-status",
            "treasurer-handover-staff",
            "login"
          ]
        : targetRequiresAuth
          ? ["login", "home"]
          : ["home", "login"];
      const fallback =
        fallbackCandidates.find((candidate) => isNavPageVisible(candidate)) ||
        navLinksAll.find((link) => link.style.display !== "none")?.dataset.page;

      if (!fallback || fallback === targetPage) return;

      if (fromHash) {
        if (history.replaceState) {
          history.replaceState(null, "", `#${fallback}`);
        } else {
          window.location.hash = `#${fallback}`;
        }
      }
      await switchPage(fallback, { fromHash: true, bypassConsent: true });
      return;
    }

    let consentAccepted = true;
    if (!bypassConsent && consentRequiredPages.has(targetPage) && isConsentCheckReady()) {
      consentAccepted = await ensureGlobalConsentAccepted();
      if (request !== navigationRequest) return;
    }
    if (!consentAccepted) {
      pendingConsentPage = targetPage;
      showGlobalConsentModal();
      if (currentPage) {
        if (fromHash) {
          if (history.replaceState) {
            history.replaceState(null, "", "#" + currentPage);
          } else {
            window.location.hash = "#" + currentPage;
          }
        }
        return;
      }
      await switchPage("home", { fromHash: true, bypassConsent: true });
      return;
    }
    if (["dashboard-staff", "system-data-staff", "activity-log-staff", "visitor-stats-staff"].includes(targetPage) && staffViewMode !== "staff") {
      await switchPage("treasurer-handover-staff", { fromHash });
      return;
    }

    preparePageShell(targetPage);
    pageViews.forEach((section) => {
      const isTarget = section.dataset.page === targetPage;
      if (isTarget) {
        section.classList.add("active");
        // reset animation state ให้เล่นใหม่ทุกครั้ง
        section.classList.remove("section-visible");
        section.classList.add("section-appear");
        requestAnimationFrame(() => {
          if (request !== navigationRequest) return;
          section.classList.add("section-visible");
        });
      } else {
        section.classList.remove("active");
        section.classList.remove("section-visible");
      }
    });

    navLinks.forEach((link) => {
      link.classList.toggle("active", link.dataset.page === targetPage);
    });
    scheduleMobileBottomIndicatorSync();

    scrollPageToTop(targetPage, "auto");

    page = targetPage;

    // sync URL hash กับ page ปัจจุบัน (ไม่ทำตอนมาจาก hashchange)
    if (!fromHash) {
      if (history.replaceState) {
        history.replaceState(null, "", "#" + page);
      } else {
        window.location.hash = "#" + page;
      }
    }

    currentPage = page;
    // Reveal the actual page and its native skeleton before waiting for scripts.
    refreshMotionForActivePage();
    await ensurePageFeatureLoaded(targetPage);
    if (request !== navigationRequest) return;
    clearPendingPageFeatures();
    clearLoadError("feature-loader");
    markLoaderStep?.("system");

    if (page === "project-status") {
      setActiveProjectStatusContext("public");
    } else if (page === "dashboard-staff") {
      setActiveProjectStatusContext("staff");
      window.sgcuSetStaffProjectWorkflowTab?.("checks");
    }

    const filterBar = document.getElementById("filterBarStaff");
    if (filterBar) {
      const hostStatus = document.getElementById("filterBarHostStaff");
      const hostDashboard = document.getElementById("filterBarHostDashboardStaff");
      if (page === "dashboard-staff" && hostDashboard) {
        hostDashboard.appendChild(filterBar);
        filterBar.style.display = "grid";
      } else if (hostStatus) {
        hostStatus.appendChild(filterBar);
      }
    }

    window.sgcuVisitorCounter?.trackPageVisit?.(page)?.catch((error) => console.warn("Page visitor count unavailable", error));
    if (window.localStorage) {
      localStorage.setItem("lastActivePage", page);
    }
    if (typeof window.syncProjectMobileActionBar === "function") {
      window.syncProjectMobileActionBar();
    }
    if (typeof window.syncDashboardMobileActionBar === "function") {
      window.syncDashboardMobileActionBar();
    }
    window.sgcuScheduleVisibleChartsRefresh?.(page);

    if (previousPage && previousPage !== page) {
      window.sgcuAnalytics?.trackPageView?.(page);
    }

    refreshMotionForActivePage();
    window.dispatchEvent(new CustomEvent("sgcu:page-active", { detail: { page: targetPage } }));
    requestAnimationFrame(() => {
      if (request !== navigationRequest) return;
      window.dispatchEvent(new CustomEvent("sgcu:page-active", { detail: { page: targetPage } }));
      window.sgcuScheduleVisibleChartsRefresh?.(targetPage);
    });

    if (page === "home") {
      const loadHomeData = () => runFeatureTask("news", "loadNewsFromSheet");
      if (hasLoaderUi && markLoaderStep) {
        await loadHomeData();
      } else {
        scheduleIdleTask(() => runBackgroundTask(loadHomeData, "home-loader-data"));
      }
    } else if (page === "news") {
      await runFeatureTask("news", "loadNewsFromSheet");
    } else if (page === "financial-docs") {
      await runFeatureTask("financial-docs", "loadDownloadDocuments");
    } else if (["content-management-staff", "content-news-staff", "content-documents-staff"].includes(page)) {
      await runFeatureTask(page, "initContentManagementStaffPage");
    } else if (page === "system-data-staff") {
      window.sgcuHealthCheck?.init?.();
    } else if (page === "activity-log-staff") {
      window.sgcuAuditLog?.initDashboard?.();
    }

    if (request !== navigationRequest) return;
    if (typeof shouldLoadProjectDataForPage === "function" && shouldLoadProjectDataForPage(page)) {
      const projectStatusCtxKey = page === "project-status" ? "public" : "staff";
      if (typeof ensureProjectStatusChartShell === "function") {
        void ensureProjectStatusChartShell(projectStatusCtxKey).catch((error) => {
          console.warn("project status chart shell failed to initialize - app.init.js", error);
        });
      }
      if (page === "project-status" && !projectsLoaded) {
        setLoading(true, "public");
        setProjectDataLoadState("info", "กำลังโหลดข้อมูลโครงการ...");
        const loadProjects = () => loadProjectStatusPageData(page);
        if (hasLoaderUi && markLoaderStep) {
          await loadProjects();
        } else {
          scheduleIdleTask(() => runBackgroundTask(loadProjects, "project-status-data"), 100);
        }
      } else {
        await ensureProjectDataLoaded();
        if (request !== navigationRequest) return;
        await finishProjectStatusPageLoad(page);
      }
    }
    if (request === navigationRequest) markLoaderStep?.("data");
  }

  // คลิกเมนูด้านบน
  navLinks.forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      if (link.getAttribute("aria-disabled") === "true") return;
      const page = link.dataset.page;
      if (!page) return;
      const activePage = document.querySelector(".page-view.active")?.dataset.page || "";
      if (!navigationPending && (page === currentPage || page === activePage)) {
        scrollPageToTop(page);
        return;
      }
      void switchPage(page);
    });
  });

  // ตั้งค่าหน้าเริ่มต้นให้กลับมาที่ Home เสมอหลัง loader ครบ 100%
  const defaultPage =
    document.querySelector(".page-view.active")?.dataset.page ||
    navLinks[0]?.dataset.page ||
    "home";

  const isValidPage = (page) =>
    Array.from(pageViews).some((sec) => sec.dataset.page === page);

  const initialHashPage = window.location.hash.replace("#", "");
  const hasValidInitialHash = !!initialHashPage && isValidPage(initialHashPage);
  const initialPage = hasValidInitialHash ? initialHashPage : isValidPage("home") ? "home" : defaultPage;

  configureLoaderForInitialPage();
  await switchPage(initialPage, { fromHash: true });
  scheduleMobileBottomIndicatorSync();
  prefetchFeatureScriptsInIdle();

  window.addEventListener("resize", scheduleMobileBottomIndicatorSync, { passive: true });
  window.addEventListener("orientationchange", scheduleMobileBottomIndicatorSync, { passive: true });
  window.addEventListener("sgcu:mobile-menu-state", scheduleMobileBottomIndicatorSync);
  window.addEventListener("sgcu:mobile-bottom-nav-visibility", scheduleMobileBottomIndicatorSync);

  // รองรับเปลี่ยน hash ด้วยตนเอง (#about, #status ฯลฯ)
  window.addEventListener("hashchange", () => {
    const hashPage = window.location.hash.replace("#", "");
    if (!hashPage) return;
    if (Array.from(pageViews).some((sec) => sec.dataset.page === hashPage)) {
      void switchPage(hashPage, { fromHash: true });
    }
  });

  window.addEventListener("sgcu:login-profile-state", (event) => {
    const state = event?.detail || {};
    const activePage = document.querySelector(".page-view.active")?.dataset.page || currentPage || "";
    if (state.isAuthenticated && state.isComplete === false && shouldBlockForIncompleteLoginProfile(activePage)) {
      replaceHashWithLogin();
      void switchPage("login", { fromHash: true, bypassConsent: true }).then(() => {
        showLoginProfileGateMessage();
        scrollLoginProfileGateTargetIntoView();
      });
    }
  });
  if (shouldBlockForIncompleteLoginProfile(document.querySelector(".page-view.active")?.dataset.page || currentPage || "")) {
    replaceHashWithLogin();
    void switchPage("login", { fromHash: true, bypassConsent: true }).then(() => {
      showLoginProfileGateMessage();
      scrollLoginProfileGateTargetIntoView();
    });
  }

  // ===== 10) Hamburger + เมนูมือถือ =====
  const hamburgerBtn = document.getElementById("hamburgerBtn");
  const mobileMenu = document.getElementById("mobileMenu");
  const mobileMenuGroups = Array.from(document.querySelectorAll(".mobile-menu-group"));
  const navGroupToggles = Array.from(document.querySelectorAll(".nav-group-toggle"));
  const navGroupMenus = Array.from(document.querySelectorAll(".nav-group-menu"));
  let navHoverOpenTimer;
  let navHoverCloseTimer;
  const clearNavHoverTimers = () => {
    clearTimeout(navHoverOpenTimer);
    clearTimeout(navHoverCloseTimer);
  };

  const closeDesktopNavGroups = () => {
    clearNavHoverTimers();
    navGroupToggles.forEach((btn) => {
      btn.setAttribute("aria-expanded", "false");
      const host = btn.closest(".nav-group");
      if (host) host.classList.remove("is-open");
    });
    navGroupMenus.forEach((menu) => {
      menu.classList.remove("show");
      menu.setAttribute("aria-hidden", String(!menu.closest(".nav-group")?.classList.contains("is-single")));
    });
  };

  if (hamburgerBtn && mobileMenu) {
    initMobileMenuViewport(mobileMenu, hamburgerBtn);
    hamburgerBtn.setAttribute("aria-expanded", "false");
    mobileMenu.setAttribute("aria-hidden", "true");

    document.addEventListener("click", (e) => {
      if (!mobileMenu.classList.contains("show")) return;
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (mobileMenu.contains(target) || hamburgerBtn.contains(target)) return;
      setMobileMenuState(mobileMenu, hamburgerBtn, false);
    });
  }
  initMobileMenuGroups(mobileMenuGroups);
  if (navGroupToggles.length) {
    closeDesktopNavGroups();

    navGroupToggles.forEach((btn) => {
      const host = btn.closest(".nav-group");
      const menu = host?.querySelector(".nav-group-menu");
      if (!host || !menu) return;
      let keyboardNavigation = true;
      let lastPointerType = "";
      host.addEventListener("pointerdown", (event) => {
        lastPointerType = event.pointerType;
        keyboardNavigation = false;
      });
      const openGroup = () => {
        if (host.classList.contains("is-single")) return;
        closeDesktopNavGroups();
        btn.setAttribute("aria-expanded", "true");
        host.classList.add("is-open");
        menu.classList.add("show");
        menu.setAttribute("aria-hidden", "false");
      };
      host.addEventListener("pointerenter", (event) => {
        if (event.pointerType !== "mouse") return;
        clearNavHoverTimers();
        if (!menu.classList.contains("show")) {
          navHoverOpenTimer = setTimeout(openGroup, 180);
        }
      });
      host.addEventListener("pointerleave", (event) => {
        if (event.pointerType !== "mouse") return;
        clearNavHoverTimers();
        navHoverCloseTimer = setTimeout(() => {
          if (!keyboardNavigation || !host.contains(document.activeElement)) closeDesktopNavGroups();
        }, 250);
      });
      host.addEventListener("focusout", (event) => {
        if (!host.contains(event.relatedTarget)) closeDesktopNavGroups();
      });
      host.addEventListener("keydown", (event) => {
        keyboardNavigation = true;
        if (event.key !== "Escape") return;
        event.preventDefault();
        closeDesktopNavGroups();
        btn.focus();
      });
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        // Native keyboard activation has detail 0; touch must still toggle.
        const pointerType = event.pointerType || lastPointerType;
        if (event.detail > 0 && pointerType === "mouse") {
          openGroup();
          return;
        }
        const isOpen = menu.classList.contains("show");
        closeDesktopNavGroups();
        if (!isOpen) openGroup();
      });
    });

    navGroupMenus.forEach((menu) => {
      menu.addEventListener("click", (event) => {
        const target = event.target;
        if (target instanceof HTMLAnchorElement && target.dataset.page) {
          closeDesktopNavGroups();
        }
      });
    });

    document.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest(".nav-group")) return;
      closeDesktopNavGroups();
    });
  }


  // ปุ่มลัดที่หน้า Hero: มี data-goto-page (เช่น “ดูสถานะโครงการทั้งหมด”)
  document.querySelectorAll("[data-goto-page]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const page = btn.dataset.gotoPage;
      if (!page) return;
      if (!isUserAuthenticated && !isNavPageVisible(page)) {
        void switchPage("login");
        return;
      }
      void switchPage(page);
    });
  });

  const billingProject = document.getElementById("homeBillingProject");
  if (billingProject) {
    const club = document.getElementById("homeBillingClub");
    const buyer = document.getElementById("homeBillingBuyer");
    const result = document.getElementById("homeBillingResult");
    const status = document.getElementById("homeBillingStatus");
    let loadingClubs = false;
    const loadBillingClubs = async () => {
      if (loadingClubs || club.options.length > 1) return;
      loadingClubs = true;
      club.disabled = true;
      club.options[0].text = "กำลังโหลดรายชื่อชมรม…";
      try {
        await featureLoader.ensureBillingCatalog();
        const items = await loadOrgFiltersFromPublicCache();
        const year = resolveCurrentAcademicYearBE();
        const names = (items || [])
          .filter(item => item.group.startsWith("ชมรม"))
          .map(item => window.sgcuBudgetOrgOptions.getOrgNameForYear(item, year))
          .filter(Boolean);
        for (const name of [...new Set(names)].sort((a, b) => a.localeCompare(b, "th"))) {
          club.add(new Option(name, name));
        }
        club.options[0].text = names.length ? "เลือกชื่อชมรมจากทะเบียน" : "ยังไม่มีรายชื่อชมรมในทะเบียนปีนี้";
      } catch {
        club.options[0].text = "โหลดรายชื่อไม่ได้ กรุณาเลือกประเภทโครงการอีกครั้ง";
      } finally {
        club.disabled = club.options.length < 2;
        loadingClubs = false;
      }
    };
    const renderBilling = () => {
      const project = billingProject.value;
      const isClub = project === "club";
      document.getElementById("homeBillingClubField").hidden = !isClub;
      if (isClub) void loadBillingClubs();
      const name = club.value.trim();
      let customer = "";
      if (project === "sgcu" || project === "sgcu-club") customer = "องค์การบริหารสโมสรนิสิต จุฬาฯ";
      if (project === "council") customer = "สภานิสิตจุฬาลงกรณ์มหาวิทยาลัย";
      if (isClub && name) {
        const clubName = name.startsWith("ชมรม") ? name : `ชมรม ${name}`;
        customer = clubName.endsWith("จุฬาฯ") ? clubName : `${clubName} จุฬาฯ`;
      }
      buyer.textContent = customer;
      result.hidden = !customer;
      status.textContent = "";
    };
    billingProject.addEventListener("change", renderBilling);
    club.addEventListener("change", renderBilling);
    renderBilling();
    document.getElementById("homeBillingCopy").addEventListener("click", async () => {
      if (result.hidden) return;
      const text = Array.from(result.querySelectorAll("dt"), term =>
        `${term.textContent}: ${term.nextElementSibling.textContent}`
      ).join("\n");
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = "คัดลอกข้อมูลสำหรับส่งให้ร้านแล้ว";
      } catch {
        status.textContent = "กรุณาเลือกข้อความด้านบนแล้วคัดลอกเพื่อส่งให้ร้าน";
      }
    });
  }

  // Keep native details semantics while animating both opening and closing.
  const mobileFaq = window.matchMedia("(max-width: 820px)");
  const faqItems = [...document.querySelectorAll(".home-faq-item")];
  let faqTransition;

  function toggleFaq(selected) {
    const previous = faqTransition;
    const target = (previous ? previous.target === selected : selected.open) ? null : selected;
    const items = faqItems.filter(item => item.open || item === target);
    const startHeights = items.map(item => item.getBoundingClientRect().height);
    const startTop = selected.getBoundingClientRect().top;
    previous?.cancel();
    const list = selected.parentElement;
    list.classList.add("is-resizing");
    if (target) target.open = true;

    for (const item of items) {
      item.style.overflow = "clip";
      item.classList.toggle("is-closing", item !== target);
    }
    const tracks = items.map((item, index) => {
      const summary = item.querySelector("summary");
      const end = item === target ? item.getBoundingClientRect().height :
        summary.getBoundingClientRect().height + parseFloat(getComputedStyle(item).borderBottomWidth);
      return { item, start: startHeights[index], end };
    });
    const animations = [];
    const cancel = () => {
      for (const animation of animations) {
        animation.onfinish = null;
        animation.cancel();
      }
      list.classList.remove("is-resizing");
      faqTransition = null;
    };
    const finish = () => {
      for (const { item } of tracks) {
        item.open = item === target;
        item.style.overflow = "";
        item.classList.remove("is-closing");
      }
      cancel();
    };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobile = mobileFaq.matches;
    const distance = Math.max(0, ...tracks.map(track => Math.abs(track.end - track.start)));
    if (reduced || distance < 1) {
      finish();
    } else {
      const timing = {
        duration: mobile ? Math.min(620, 220 + distance * 0.38) : Math.min(440, 230 + distance * 0.28),
        easing: "ease-in-out",
        fill: "both"
      };
      let heightChangeAbove = 0;
      for (const { item, start, end } of tracks) {
        animations.push(item.animate([{ height: `${start}px` }, { height: `${end}px` }], timing));
        if (mobile && (item.compareDocumentPosition(selected) & Node.DOCUMENT_POSITION_FOLLOWING)) {
          heightChangeAbove += end - start;
        }
      }
      // Offset the height lost above the tapped heading on the same layout
      // timeline. The heading stays still while the previous answer folds away.
      if (heightChangeAbove) {
        animations.push(selected.closest(".home-snap-container").animate([
          { marginTop: `${heightChangeAbove}px` },
          { marginTop: "0px" }
        ], timing));
      }
    }
    if (mobile) {
      const shift = selected.getBoundingClientRect().top - startTop;
      if (Math.abs(shift) >= 0.5) window.scrollBy({ top: shift, behavior: "instant" });
    }
    if (!animations.length) return;
    faqTransition = { target, cancel, finish };
    animations[0].onfinish = finish;
  }

  mobileFaq.addEventListener("change", () => faqTransition?.finish());
  faqItems.forEach(details => {
    if (details.hasAttribute("data-home-faq-desktop-open")) details.open = !mobileFaq.matches;
    details.querySelector("summary")?.addEventListener("click", event => {
      event.preventDefault();
      toggleFaq(details);
    });
  });

  document.querySelectorAll("[data-home-scroll-next]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const newsPanel = document.querySelector('.page-view[data-page="home"] .home-snap-panel:nth-of-type(2)');
      if (newsPanel instanceof HTMLElement) {
        newsPanel.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      document.querySelector(".home-news")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  // ===== 5) Modal รายละเอียดโครงการ =====
  const closeProjectModalSafely = () => {
    if (typeof closeProjectModal === "function") {
      closeProjectModal();
      return;
    }
    if (projectModalEl && typeof closeDialog === "function") {
      closeDialog(projectModalEl);
      return;
    }
    if (projectModalEl) {
      projectModalEl.classList.remove("show");
      projectModalEl.setAttribute("aria-hidden", "true");
    }
  };
  if (projectModalCloseEl) {
    projectModalCloseEl.addEventListener("click", closeProjectModalSafely);
  }
  if (projectModalEl) {
    projectModalEl.addEventListener("click", (e) => {
      if (e.target === projectModalEl) {
        closeProjectModalSafely();
      }
    });
  }

  // ===== X) Modal ข่าว/ประกาศ =====
  const closeNewsModalSafely = () => {
    if (typeof closeNewsModal === "function") {
      closeNewsModal();
      return;
    }
    if (newsModalEl && typeof closeDialog === "function") {
      closeDialog(newsModalEl);
      return;
    }
    if (newsModalEl) {
      newsModalEl.classList.remove("show");
      newsModalEl.setAttribute("aria-hidden", "true");
    }
  };
  if (newsModalCloseEl) {
    newsModalCloseEl.addEventListener("click", closeNewsModalSafely);
  }
  if (newsModalEl) {
    newsModalEl.addEventListener("click", (e) => {
      if (e.target === newsModalEl) {
        closeNewsModalSafely();
      }
    });
  }

  // ปุ่ม Esc: ปิดโมดัลที่เปิดอยู่ หรือปิดเมนูมือถือ
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (globalConsentModal?.classList.contains("show")) {
      e.preventDefault();
      void dismissGlobalConsent();
      return;
    }
    const activeDialogEl =
      typeof getActiveDialog === "function" ? getActiveDialog() : null;
    if (activeDialogEl) {
      closeDialog(activeDialogEl);
      return;
    }
    const menuEl = document.getElementById("mobileMenu");
    const buttonEl = document.getElementById("hamburgerBtn");
    if (menuEl && buttonEl && menuEl.classList.contains("show")) {
      setMobileMenuState(menuEl, buttonEl, false);
    }
    closeDesktopNavGroups();
  });

  ["projectScopeStaff", "projectStatusFilterStaff", "projectAdvanceFilterStaff", "projectMonthFromStaff", "projectMonthToStaff", "projectCompareOrgsStaff"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", () => refreshProjectStatus("staff"));
  });
  document.getElementById("projectCompareLevelStaff")?.addEventListener("change", () => {
    document.querySelectorAll("#projectCompareOrgsStaff input").forEach((el) => { el.checked = false; });
    document.getElementById("projectCompareSearchStaff").value = "";
    refreshProjectStatus("staff");
  });
  document.getElementById("projectCompareSearchStaff")?.addEventListener("input", () => filterProjectComparisonOptions());
  document.getElementById("projectCompareClearStaff")?.addEventListener("click", () => {
    document.querySelectorAll("#projectCompareOrgsStaff input").forEach((el) => { el.checked = false; });
    refreshProjectStatus("staff");
  });
  document.getElementById("projectFiltersDoneStaff")?.addEventListener("click", () => {
    document.getElementById("dashboardFilterCloseStaff")?.click();
  });
  document.getElementById("projectFiltersResetStaff")?.addEventListener("click", () => resetProjectFilters("staff"));

  // ===== 6) Event เปลี่ยน filter ของ Project Status (public/staff) =====
  ["public", "staff"].forEach((key) => {
    const ctx = projectStatusContexts[key];
    if (!ctx) return;

    if (ctx.yearSelect) {
      ctx.yearSelect.addEventListener("change", async () => {
        setActiveProjectStatusContext(key);
        const selectedYear = ctx.yearSelect.value;
        if (typeof switchProjectSourceYear === "function" && selectedYear && selectedYear !== "all") {
          await switchProjectSourceYear(selectedYear);
          return;
        }
        refreshProjectStatus(key);
      });
    }
    if (ctx.orgTypeSelect) {
      ctx.orgTypeSelect.addEventListener("change", () => {
        setActiveProjectStatusContext(key);
        initOrgOptions();
        refreshProjectStatus(key);
      });
    }
    if (ctx.orgSelect) {
      ctx.orgSelect.addEventListener("change", () => {
        setActiveProjectStatusContext(key);
        refreshProjectStatus(key);
      });
    }
    if (ctx.projectSearchInput) {
      const debouncedSearch = debounce(() => {
        setActiveProjectStatusContext(key);
        refreshProjectStatus(key);
      }, 180);
      ctx.projectSearchInput.addEventListener("input", debouncedSearch);
    }
    if (ctx.projectSearchClearBtn && ctx.projectSearchInput) {
      ctx.projectSearchClearBtn.addEventListener("click", () => {
        if (key === "staff") {
          ctx.projectSearchInput.value = "";
          refreshProjectStatus(key);
        } else {
          resetProjectFilters(key);
        }
        ctx.projectSearchInput.focus();
      });
    }
    if (ctx.projectRefreshDataBtn) {
      ctx.projectRefreshDataBtn.addEventListener("click", () => {
        setActiveProjectStatusContext(key);
        void forceRefreshProjectData(key);
      });
    }
    if (ctx.projectExportCsvBtn) {
      ctx.projectExportCsvBtn.addEventListener("click", () => {
        exportVisibleProjectsCsv(key);
      });
    }
    if (ctx.closureStatusChartDownloadBtn) {
      ctx.closureStatusChartDownloadBtn.addEventListener("click", () => {
        downloadClosureStatusChartPng(key);
      });
    }
    if (ctx.projectClosureMailMergeExportBtn) {
      ctx.projectClosureMailMergeExportBtn.addEventListener("click", () => {
        exportClosureMailMergeCsv(key);
      });
    }
    if (ctx.projectClosureExportUntilMonthInput) {
      ctx.projectClosureExportUntilMonthInput.addEventListener("change", () => {
        setActiveProjectStatusContext(key);
        updateStaffProjectOperationsPanel(getVisibleProjectsForContext(key));
      });
    }
    if (ctx.projectClosureExportClearMonthBtn && ctx.projectClosureExportUntilMonthInput) {
      ctx.projectClosureExportClearMonthBtn.addEventListener("click", () => {
        ctx.projectClosureExportUntilMonthInput.value = "";
        setActiveProjectStatusContext(key);
        updateStaffProjectOperationsPanel(getVisibleProjectsForContext(key));
      });
    }
    if (ctx.longestOpenAssistantFilterEl) {
      ctx.longestOpenAssistantFilterEl.addEventListener("change", () => {
        setActiveProjectStatusContext(key);
        refreshProjectStatus(key);
      });
    }
    if (ctx.longestOpenStatusFilterEl) {
      ctx.longestOpenStatusFilterEl.addEventListener("change", () => {
        setActiveProjectStatusContext(key);
        refreshProjectStatus(key);
      });
    }
  });

  // ===== 7) โหลดโครงสร้างองค์กร (Home section) แบบ background =====
  scheduleIdleTask(() => runBackgroundTask(
    () => runFeatureTask("org-structure", "loadOrgStructure"),
    "orgStructure"
  ));

  // ===== 8) Sorting ตารางโครงการ (public/staff) =====
  ["public", "staff"].forEach((key) => {
    const ctx = projectStatusContexts[key];
    if (!ctx || !ctx.tableBodyEl) return;

    const ths = ctx.tableBodyEl.closest("table")?.querySelectorAll("th.sortable") || [];
    ths.forEach((th) => {
      th.addEventListener("click", () => {
        const sortKey = th.dataset.sort;
        setActiveProjectStatusContext(key);
        if (currentSort.key === sortKey) {
          currentSort.direction =
            currentSort.direction === "asc" ? "desc" : "asc";
        } else {
          currentSort.key = sortKey;
          currentSort.direction = "asc";
        }

        syncProjectSortIndicators(key);
        refreshProjectStatus(key);
      });
    });
  });

  // ===== 9) Toggle ระหว่าง Status / Calendar (public + staff) =====
  ["public", "staff"].forEach((key) => {
    const ctx = projectStatusContexts[key];
    if (!ctx || !ctx.viewToggleBtns || !ctx.statusViewEl || !ctx.calendarViewEl) return;

    ctx.viewToggleBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!isUserAuthenticated && key === "staff") return;
        setActiveProjectStatusContext(key);
        const target = btn.dataset.view; // 'status', 'calendar', 'ops' หรือ '-staff'

        ctx.viewToggleBtns.forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");

        const isCalendar = target.includes("calendar");
        const isDashboard = target.includes("dashboard");
        const isOps = target.includes("ops");
        if (ctx.statusViewEl) {
          ctx.statusViewEl.style.display = isCalendar || isDashboard || isOps ? "none" : "block";
        }
        if (ctx.calendarViewEl) {
          ctx.calendarViewEl.style.display = isCalendar ? "block" : "none";
        }
        if (ctx.projectStaffOpsPanelEl) {
          ctx.projectStaffOpsPanelEl.style.display = isOps ? "block" : "none";
        }
        if (ctx.dashboardViewEl) {
          ctx.dashboardViewEl.style.display = isDashboard ? "block" : "none";
        }
        if (ctx.filterBarEl) {
          ctx.filterBarEl.style.display = isCalendar ? "none" : "grid";
        }
        if (isCalendar) {
          generateCalendar();
        }
        if (typeof window.syncProjectMobileActionBar === "function") {
          window.syncProjectMobileActionBar();
        }
        if (typeof window.syncDashboardMobileActionBar === "function") {
          window.syncDashboardMobileActionBar();
        }
      });
    });
  });

  initProjectMobileActionBar();
  initDashboardMobileActionBar();
  initMeetingRoomMobileActionBar();
  initDirectoryMobileActionBar();

  // ===== System Data Staff: Project Sources / Activity Log =====
  const dashboardStaffMainSourcesTabEl = document.getElementById("dashboardStaffMainSourcesTab");
  const dashboardStaffMainAuditTabEl = document.getElementById("dashboardStaffMainAuditTab");
  const dashboardStaffSourcesPanelEl = document.getElementById("dashboardStaffSourcesPanel");
  const dashboardStaffAuditPanelEl = document.getElementById("dashboardStaffAuditPanel");
  const setDashboardStaffMainTab = (tab = "sources") => {
    const showSources = tab === "sources";
    const showAudit = tab === "audit";
    if (dashboardStaffSourcesPanelEl) dashboardStaffSourcesPanelEl.hidden = !showSources;
    if (dashboardStaffAuditPanelEl) dashboardStaffAuditPanelEl.hidden = !showAudit;
    if (dashboardStaffMainSourcesTabEl) {
      dashboardStaffMainSourcesTabEl.classList.toggle("is-active", showSources);
      dashboardStaffMainSourcesTabEl.setAttribute("aria-selected", showSources ? "true" : "false");
    }
    if (dashboardStaffMainAuditTabEl) {
      dashboardStaffMainAuditTabEl.classList.toggle("is-active", showAudit);
      dashboardStaffMainAuditTabEl.setAttribute("aria-selected", showAudit ? "true" : "false");
    }
    if (showAudit) {
      window.sgcuAuditLog?.initDashboard?.();
    }
  };

  if (dashboardStaffMainSourcesTabEl) {
    dashboardStaffMainSourcesTabEl.addEventListener("click", () => setDashboardStaffMainTab("sources"));
  }
  if (dashboardStaffMainAuditTabEl) {
    dashboardStaffMainAuditTabEl.addEventListener("click", () => setDashboardStaffMainTab("audit"));
  }
  if (dashboardStaffMainSourcesTabEl || dashboardStaffMainAuditTabEl) {
    setDashboardStaffMainTab("sources");
  } else if (dashboardStaffAuditPanelEl) {
    dashboardStaffAuditPanelEl.hidden = false;
  }


  // ===== 10) Tabs Borrow & Return Assets =====
  const assetTabBtns = document.querySelectorAll(".tab-btn[data-assets-tab]");
  const assetsOverview = document.getElementById("assetsOverview");
  const assetsList = document.getElementById("assetsList");

  if (assetTabBtns.length && assetsOverview && assetsList) {
    assetTabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.assetsTab; // 'overview' | 'list'
        assetTabBtns.forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");

        if (target === "overview") {
          assetsOverview.style.display = "block";
          assetsList.style.display = "none";
          assetsOverview.classList.add("section-visible");
          assetsList.classList.remove("section-visible");
        } else {
          assetsOverview.style.display = "none";
          assetsList.style.display = "block";
          assetsList.classList.add("section-visible");
          assetsOverview.classList.remove("section-visible");
        }
      });
    });
  }

  // ===== 10.5) Borrow form: derive faculty from student ID =====
  const borrowStudentId = document.getElementById("borrowStudentId");
  const borrowStudentIdWarning = document.getElementById("borrowStudentIdWarning");
  const borrowFaculty = document.getElementById("borrowFaculty");
  const borrowFacultyWarning = document.getElementById("borrowFacultyWarning");
  const borrowYear = document.getElementById("borrowYear");
  const borrowYearWarning = document.getElementById("borrowYearWarning");
  if (borrowStudentId && borrowFaculty && borrowYear) {
    const facultyMap = {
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
      "40": "สำนักทรัพยากรทางการเกษตร",
      "56": "สถาบันนวัตกรรมบูรณาการฯ"
    };

    const updateBorrowFaculty = () => {
      const rawValue = borrowStudentId.value;
      const digits = rawValue.replace(/\D/g, "");
      const hasNonDigits = rawValue.trim() !== "" && digits.length !== rawValue.replace(/\s/g, "").length;
      if (borrowStudentIdWarning) {
        if (hasNonDigits) {
          borrowStudentIdWarning.textContent = "กรุณากรอกตัวเลขเท่านั้น";
          borrowStudentIdWarning.hidden = false;
        } else {
          borrowStudentIdWarning.hidden = true;
        }
      }
      if (digits.length < 10) {
        borrowFaculty.value = "";
        borrowFaculty.dataset.facultyCode = "";
        if (borrowFacultyWarning) {
          borrowFacultyWarning.hidden = true;
        }
        borrowYear.value = "";
        borrowYear.dataset.yearLevel = "";
        if (borrowYearWarning) {
          borrowYearWarning.hidden = true;
        }
        return;
      }
      const code = digits.slice(-2);
      const label = facultyMap[code];
      borrowFaculty.value = label ? label : "";
      borrowFaculty.dataset.facultyCode = label ? code : "";
      if (borrowFacultyWarning) {
        borrowFacultyWarning.hidden = !!label;
      }

      const entryYearSuffix = digits.slice(0, 2);
      const entryYear = 2500 + Number(entryYearSuffix);
      const now = new Date();
      const currentYear = now.getFullYear();
      const academicYear = (now.getMonth() + 1 >= 8) ? currentYear : currentYear - 1;
      const academicYearBE = academicYear + 543;
      const yearLevel = Number.isFinite(entryYear)
        ? academicYearBE - entryYear + 1
        : NaN;
      const isValidYearLevel = yearLevel >= 1 && yearLevel <= 8;
      borrowYear.value = isValidYearLevel ? String(yearLevel) : "";
      borrowYear.dataset.yearLevel = isValidYearLevel ? String(yearLevel) : "";
      if (borrowYearWarning) {
        borrowYearWarning.hidden = isValidYearLevel;
      }
    };

    borrowStudentId.addEventListener("input", updateBorrowFaculty);
    borrowStudentId.addEventListener("blur", updateBorrowFaculty);
    updateBorrowFaculty();
  }

  document.querySelectorAll("[data-about-org-term]").forEach((button) => {
    button.addEventListener("click", (event) => {
      const container = document.getElementById("org-structure-content");
      const heading = document.getElementById("about-org-heading");
      const status = document.getElementById("aboutOrgJumpStatus");
      if (!container || !heading) return;
      event.preventDefault();
      const term = button.dataset.aboutOrgTerm;
      const tab = Array.from(container.querySelectorAll("[data-org-term]"))
        .find((item) => item.dataset.orgTerm === term);
      if (tab) {
        tab.click();
        if (status) status.hidden = true;
      } else {
        // Keep the selection until the background directory load finishes.
        container.dataset.requestedOrgTerm = term;
        if (status) {
          status.textContent = container.dataset.orgLoaded === "true"
            ? "ยังไม่มีข้อมูลโครงสร้างทีมปี 68 ให้แสดงในขณะนี้"
            : "กำลังโหลดโครงสร้างทีมเหรัญญิก ปี 68…";
          status.hidden = false;
        }
      }
      heading.focus({ preventScroll: true });
      const headerHeight = document.querySelector(".site-header")?.getBoundingClientRect().height || 0;
      window.scrollTo({
        top: window.scrollY + heading.getBoundingClientRect().top - headerHeight - 20,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
      });
    });
  });

  // === Scope pills: คลิกแล้ว highlight การ์ดทีมที่เกี่ยวข้อง ===
  const scopePills = document.querySelectorAll(".scope-pill[data-scope-target]");
  const scopeCards = document.querySelectorAll(".scope-team-card[data-scope]");

  const syncScopeCards = (target) => {
    scopePills.forEach((pill) => {
      const isActive = pill.dataset.scopeTarget === target;
      pill.classList.toggle("scope-pill-active", isActive);
      pill.setAttribute("aria-pressed", isActive ? "true" : "false");
    });

    scopeCards.forEach((card) => {
      const isActive = card.dataset.scope === target;
      if (card.closest(".about-page")) {
        card.classList.remove("scope-team-exit");
        card.classList.toggle("scope-team-active", isActive);
        card.hidden = !isActive;
        return;
      }
      if (isActive) {
        card.classList.remove("scope-team-exit");
        card.classList.add("scope-team-active");
        card.hidden = false;
      } else if (!card.hidden) {
        card.classList.remove("scope-team-active");
        card.classList.add("scope-team-exit");
        window.setTimeout(() => {
          card.hidden = true;
          card.classList.remove("scope-team-exit");
        }, 200);
      }
    });
  };

  const initialScope =
    document.querySelector(".scope-pill-active")?.dataset.scopeTarget
    || scopePills[0]?.dataset.scopeTarget;

  if (initialScope) {
    syncScopeCards(initialScope);
  }

  scopePills.forEach((pill) => {
    pill.addEventListener("click", () => {
      const target = pill.dataset.scopeTarget;
      if (!target) {
        return;
      }

      syncScopeCards(target);

      // เลื่อนสายตาไปหา card ที่ถูกเลือก (เฉพาะบนจอเล็กจะช่วยให้เห็นชัด)
      const activeCard = document.querySelector(
        `.scope-team-card[data-scope="${target}"]`
      );
      if (activeCard && !activeCard.closest(".about-page") && window.innerWidth < 900) {
        const rect = activeCard.getBoundingClientRect();
        const headerEl = document.querySelector(".site-header");
        const headerOffset = headerEl ? headerEl.getBoundingClientRect().height + 12 : 0;
        const viewTop = headerOffset;
        const viewBottom = window.innerHeight - 12;
        const isAbove = rect.top < viewTop;
        const isBelow = rect.bottom > viewBottom;

        if (isAbove || isBelow) {
          const targetY = window.scrollY + rect.top - headerOffset;
          window.scrollTo({ top: targetY, behavior: "smooth" });
        }
      }
    });
  });

  // เรียก motion ครั้งแรกสำหรับหน้าเริ่มต้น
  refreshMotionForActivePage();

  if (appLoaderEl) {
    if (!hasValidInitialHash && currentPage !== "home" && isValidPage("home")) {
      await switchPage("home", { fromHash: false, bypassConsent: true });
    } else if (!hasValidInitialHash && window.location.hash !== "#home" && isValidPage("home")) {
      if (history.replaceState) {
        history.replaceState(null, "", "#home");
      } else {
        window.location.hash = "#home";
      }
    }
    // Include a rendered frame before declaring the startup page ready.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await loaderReadyPromise;
    window.clearTimeout(loaderWaitTimer);
    await window.finishAppLoaderMotion?.(appLoaderEl);
    requestAnimationFrame(() => {
      appLoaderEl.classList.add("is-hidden");
      appLoaderEl.setAttribute("aria-busy", "false");
      window.removeEventListener("sgcu:auth-state", onInitialLoaderAuthState);
      markLoaderStep = null;
      updateLoaderProgress = null;
    });
  }
});
