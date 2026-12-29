/* ข่าวและประกาศจากฝ่ายเหรัญญิก */

const HOME_NEWS_PREVIEW_LIMIT = 3;
const NEWS_AUTO_POPUP_RECENT_DAYS = 7;
const NEWS_AUTO_POPUP_STORAGE_KEY = "sgcu:auto-news-popup:v1";
const NEWS_PUBLIC_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const NEWS_PUBLIC_CACHE_LIMIT = 30;
const NEWS_PAGE_SIZE = 12;
let newsCurrentPage = 1;
let newsPageFilterKey = "";
const newsFilterState = {
  query: "",
  year: "all",
  category: "all",
  audience: "all",
  sort: "latest"
};
let newsFilterInitialized = false;
let newsUsingCachedData = false;
const NEWS_CACHE_SOURCE_FIRESTORE = "firestore";
const NEWS_CACHE_SOURCE_PUBLIC_CACHE = "publicCache";
const NEWS_CACHE_SOURCE_SHEETS = "sheets";
let newsScheduleRefreshTimer = null;
let newsAutoPopupScheduled = false;
let newsAutoPopupShownThisSession = false;

function toggleNewsSkeleton(isLoading) {
  const homePreview = document.getElementById("homeNewsPreview");
  if (homeNewsSkeletonEl) {
    homeNewsSkeletonEl.style.display = isLoading ? "grid" : "none";
  }
  if (homePreview) {
    homePreview.style.display = isLoading ? "none" : "";
    const dots = document.getElementById("homeNewsDots");
    if (dots) dots.hidden = isLoading;
  }
  if (newsListSkeletonEl) {
    newsListSkeletonEl.style.display = isLoading ? "grid" : "none";
  }
  if (newsListEl) {
    newsListEl.style.display = isLoading ? "none" : "";
  }
}

function normalizeNewsFirestoreDate(value) {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value.toDate === "function") {
    const date = value.toDate();
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : "";
  }
  return value.toString ? value.toString().trim() : "";
}

function normalizeNewsStoredDate(value) {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value.toDate === "function") {
    const date = value.toDate();
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const date = new Date(trimmed);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

function normalizeNewsPublishAt(value) {
  const date = normalizeNewsStoredDate(value);
  return date ? date.toISOString() : "";
}

function isNewsCurrentlyVisible(item, nowMs = Date.now()) {
  const status = (item?.status || "published").toString();
  if (status !== "published") return false;

  const publishDate = normalizeNewsStoredDate(item.publishAt);
  if (publishDate && publishDate.getTime() > nowMs) return false;

  return true;
}

function getVisibleNewsItems() {
  const nowMs = Date.now();
  return newsItems.filter((item) => isNewsCurrentlyVisible(item, nowMs));
}

function scheduleNextNewsRefresh() {
  if (newsScheduleRefreshTimer) {
    clearTimeout(newsScheduleRefreshTimer);
    newsScheduleRefreshTimer = null;
  }

  const nowMs = Date.now();
  const nextPublishMs = newsItems
    .map((item) => normalizeNewsStoredDate(item.publishAt)?.getTime() || 0)
    .filter((timeMs) => timeMs > nowMs)
    .sort((a, b) => a - b)[0];

  if (!nextPublishMs) return;

  newsScheduleRefreshTimer = setTimeout(() => {
    newsScheduleRefreshTimer = null;
    renderNewsList();
  }, Math.max(1000, Math.min(nextPublishMs - nowMs + 1000, 2147483647)));
}

function normalizeNewsFirestoreItem(docSnap) {
  const data = docSnap?.data ? docSnap.data() : {};
  const title = (data.title || "").toString().trim();
  if (!title) return null;
  return {
    id: docSnap.id || data.id || `FS-NEWS-${title}`,
    title,
    date: normalizeNewsFirestoreDate(data.date || data.publishedAt || data.createdAt),
    year: (data.academicYear || data.year || "").toString().trim(),
    category: (data.category || "").toString().trim(),
    audience: (data.audience || "").toString().trim(),
    summary: (data.summary || data.body || "").toString().trim(),
    previewUrl: (data.previewUrl || data.url || "").toString().trim(),
    expireDate: normalizeNewsFirestoreDate(data.expireDate),
    publishAt: normalizeNewsPublishAt(data.publishAt),
    pinned: data.pinned === true,
    status: (data.status || "published").toString()
  };
}

function normalizeNewsPublicCacheItem(data, index) {
  const title = (data?.title || "").toString().trim();
  if (!title) return null;
  return {
    id: data.id || `CACHE-NEWS-${index + 1}-${title}`,
    title,
    date: normalizeNewsFirestoreDate(data.date || data.publishedAt || data.createdAt),
    year: (data.academicYear || data.year || "").toString().trim(),
    category: (data.category || "").toString().trim(),
    audience: (data.audience || "").toString().trim(),
    summary: (data.summary || data.body || "").toString().trim(),
    previewUrl: (data.previewUrl || data.url || "").toString().trim(),
    expireDate: normalizeNewsFirestoreDate(data.expireDate),
    publishAt: normalizeNewsPublishAt(data.publishAt),
    pinned: data.pinned === true,
    status: (data.status || "published").toString()
  };
}

function sortNewsItems(list) {
  return list.sort((a, b) => {
    const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;

    const dA = parseNewsDate(a.date);
    const dB = parseNewsDate(b.date);
    const tA = dA ? dA.getTime() : 0;
    const tB = dB ? dB.getTime() : 0;

    if (tA === tB) return 0;
    return tB - tA;
  });
}

async function loadNewsFromPublicCache() {
  const store = window.sgcuFirestore || {};
  const appConfig = typeof SGCU_APP_CONFIG === "object" && SGCU_APP_CONFIG ? SGCU_APP_CONFIG : {};
  const collectionName = window.sgcuContentLayout?.collection("publicCache") || appConfig.firestore?.collections?.publicCache || "publicCache";
  if (!store.db || !store.doc || !store.getDoc) return null;

  const snap = await (store.getDocFromServer || store.getDoc)(store.doc(store.db, collectionName, "news"));
  const data = snap?.exists?.() ? snap.data() || {} : {};
  // A full preview cache may omit older news; read the complete published collection.
  if (!Array.isArray(data.items) || data.items.length >= NEWS_PUBLIC_CACHE_LIMIT) return null;


  const items = data.items
    .map((item, index) => normalizeNewsPublicCacheItem(item, index))
    .filter(Boolean)
    .filter((item) => item.status === "published");
  return sortNewsItems(items);
}

async function loadNewsFromFirestore() {
  const store = window.sgcuFirestore || {};
  const appConfig = typeof SGCU_APP_CONFIG === "object" && SGCU_APP_CONFIG ? SGCU_APP_CONFIG : {};
  const collectionName = window.sgcuContentLayout?.collection("newsItems") || appConfig.firestore?.collections?.newsItems || "newsItems";
  if (!store.db || !store.collection || !store.getDocs) {
    if (window.sgcuContentLayout?.grouped()) throw new Error("ระบบข้อมูลข่าวยังไม่พร้อมใช้งาน");
    return null;
  }

  const collectionRef = store.collection(store.db, collectionName);
  const constraints = [];
  if (store.where) constraints.push(store.where("status", "==", "published"));
  const listQuery = store.query && constraints.length ? store.query(collectionRef, ...constraints) : collectionRef;
  const snapshot = await (store.getDocsFromServer || store.getDocs)(listQuery);
  const items = [];
  snapshot.forEach((docSnap) => {
    const item = normalizeNewsFirestoreItem(docSnap);
    if (item) items.push(item);
  });
  return sortNewsItems(items);
}

for (const page of ["home", "news"]) {
  globalThis.sgcuPullRefresh?.register(page, async () => {
    const items = await loadNewsFromPublicCache() || await loadNewsFromFirestore();
    if (!Array.isArray(items)) throw Error("news unavailable");
    newsItems = items;
    newsUsingCachedData = false;
    clearLoadError("news");
    renderNewsList();
  });
}

async function loadNewsFromSheet() {
  const cacheKey = window.sgcuContentLayout?.cacheKey(CACHE_KEYS.NEWS) || CACHE_KEYS.NEWS;
  const cached = getCache(cacheKey, NEWS_PUBLIC_CACHE_TTL_MS);
  newsUsingCachedData = false;
  try {
    toggleNewsSkeleton(true);

    try {
      const firestoreItems = (await loadNewsFromPublicCache()) || (await loadNewsFromFirestore());
      if (Array.isArray(firestoreItems)) {
        newsItems = firestoreItems;
        setCache(window.sgcuContentLayout?.cacheKey(CACHE_KEYS.NEWS) || CACHE_KEYS.NEWS, {
          source: NEWS_CACHE_SOURCE_PUBLIC_CACHE,
          items: newsItems
        });
        clearLoadError("news");
        renderNewsList();
        return;
      }
    } catch (firestoreErr) {
      if (window.sgcuContentLayout?.grouped()) throw firestoreErr;
      console.warn("โหลดข่าวจาก Firestore ไม่สำเร็จ ใช้ Google Sheets fallback - app.news.js", firestoreErr);
    }

    if (!NEWS_SHEET_CSV) throw new Error("ไม่มีแหล่งข้อมูลข่าวที่พร้อมใช้งาน");

    await window.sgcuVendorLoader?.ensurePapa?.();
    const csvText = await fetchTextWithProgress(NEWS_SHEET_CSV, (ratio) => {
      if (typeof updateLoaderProgress === "function") {
        updateLoaderProgress("data", ratio * 0.9);
      }
    });

    const parsed = Papa.parse(csvText, {
      header: false,
      skipEmptyLines: true
    });

    const rows = parsed.data || [];
    newsItems = [];

    if (rows.length < 2) {
      setCache(cacheKey, { source: NEWS_CACHE_SOURCE_SHEETS, items: [] });
      clearLoadError("news");
      renderNewsList();
      return;
    }

    // ข้าม header แถวแรก
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row) continue;

      const dateStr     = (row[1] || "").trim(); // B      
      const year        = (row[2] || "").trim(); // C
      const title       = (row[3] || "").trim(); // D      
      const summary     = (row[4] || "").trim(); // E
      const previewUrl  = (row[5] || "").trim(); // F
      const category    = (row[6] || "").trim(); // G
      const audience    = (row[7] || "").trim(); // H
      const expireDate  = (row[8] || "").trim(); // I      
      const pinnedRaw   = (row[9] || "").trim(); // J

      if (!title) continue;

      newsItems.push({
        id: `NEWS-${i}`,    // key ง่าย ๆ
        title,
        date: dateStr,
        year,
        category,
        audience,
        summary,
        previewUrl,
        expireDate,
        pinned: /true/i.test(pinnedRaw) || pinnedRaw === "1" // TRUE / true / 1
      });
    }

    // เรียง: ปักหมุดขึ้นก่อนเสมอ แล้วเรียงตามวันที่ออก (ล่าสุดก่อน)
    sortNewsItems(newsItems);

    setCache(window.sgcuContentLayout?.cacheKey(CACHE_KEYS.NEWS) || CACHE_KEYS.NEWS, {
      source: NEWS_CACHE_SOURCE_SHEETS,
      items: newsItems
    });
    clearLoadError("news");
    renderNewsList();
  } catch (err) {
    console.error("โหลดข่าว/ประกาศจากชีตไม่ได้  NEWS  app.js:4229 - app.news.js:109", err);
    const fallbackItems = Array.isArray(cached?.items) ? cached.items : Array.isArray(cached) ? cached : null;
    if (fallbackItems) {
      newsItems = fallbackItems;
      newsUsingCachedData = true;
      recordLoadError("news", "อัปเดตข่าวไม่สำเร็จ กำลังแสดงข้อมูลที่เก็บไว้", { showRetry: true });
      renderNewsList();
      return;
    }
    recordLoadError("news", "โหลดข่าว/ประกาศไม่สำเร็จ", { showRetry: true });
    newsItems = [];
    setInlineError(newsListEl, "ไม่สามารถโหลดข่าว/ประกาศได้ในขณะนี้", {
      onRetry: () => void loadNewsFromSheet(),
      retryLabel: "ลองโหลดข่าวใหม่"
    });
    setInlineError(document.getElementById("homeNewsPreview"), "ไม่สามารถโหลดข่าว/ประกาศได้ในขณะนี้", {
      onRetry: () => void loadNewsFromSheet(),
      retryLabel: "ลองโหลดข่าวใหม่"
    });
  } finally {
    toggleNewsSkeleton(false);
    if (typeof markLoaderStep === "function") {
      markLoaderStep("news");
    }
  }
}

function renderNewsCard(item) {
  const date = parseNewsDate(item.date);
  const dateText = date ? date.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : item.date || "-";
  const pinned = item.pinned
    ? `<span class="news-pin-indicator" role="img" aria-label="ปักหมุด" title="ข่าวปักหมุด"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g transform="rotate(35 12 12)"><path d="M8 3h8l-1 2v5l3 3v2H6v-2l3-3V5z"/><path d="M12 15v6"/></g></svg></span>`
    : "";
  const category = item.category
    ? `<span class="news-tag">${escapeNewsHtml(item.category)}</span>`
    : "";
  const audience = item.audience
    ? `<span class="news-tag">${escapeNewsHtml(item.audience)}</span>`
    : "";

  return `
    <article class="news-card" data-news-id="${escapeNewsHtml(item.id)}">
      <div class="news-card-eyebrow">
        <span class="news-card-date">${escapeNewsHtml(dateText)}</span>
        ${pinned}
      </div>
      <header class="news-card-header">
        <h3 class="news-card-title">${escapeNewsHtml(item.title)}</h3>
        <div class="news-card-meta">
          ${item.year ? `<span>ปีการศึกษา ${escapeNewsHtml(item.year)}</span>` : ""}
          ${category}
          ${audience}
        </div>
      </header>
      ${
        item.summary
          ? `<p class="news-card-summary">${escapeNewsHtml(item.summary)}</p>`
          : ""
      }
      <footer class="news-card-footer">
        ${item.previewUrl ? '<span class="news-attachment">มีเอกสารแนบ</span>' : ""}
        <button class="news-card-btn" type="button" aria-label="ดูรายละเอียด ${escapeNewsHtml(item.title)}">อ่านประกาศ <span aria-hidden="true">→</span></button>
      </footer>
    </article>
  `;
}

function renderNewsList() {
  if (!newsListEl) return;

  initNewsFilters();
  syncNewsFilterOptions();
  scheduleNextNewsRefresh();

  const filterKey = JSON.stringify(newsFilterState);
  if (filterKey !== newsPageFilterKey) newsCurrentPage = 1;
  newsPageFilterKey = filterKey;
  const visibleNewsItems = getVisibleNewsItems();

  if (!visibleNewsItems.length) {
    renderNewsPager(0);
    updateNewsFilterSummary(0, 0);
    newsListEl.innerHTML = renderListEmptyState("ยังไม่มีข่าวหรือประกาศ", "เมื่อมีข่าวหรือประกาศใหม่จะแสดงที่นี่", "document");
    renderHomeNewsPreview();
    return;
  }

  const processedItems = getProcessedNewsItems();
  const pinnedItems = processedItems.filter((item) => item.pinned);
  const otherItems = processedItems.filter((item) => !item.pinned);
  renderNewsPager(processedItems.length);
  const filteredItems = [...pinnedItems, ...otherItems].slice((newsCurrentPage - 1) * NEWS_PAGE_SIZE, newsCurrentPage * NEWS_PAGE_SIZE);
  updateNewsFilterSummary(filteredItems.length, processedItems.length, visibleNewsItems.length);

  if (!processedItems.length) {
    newsListEl.innerHTML = renderListEmptyState("ไม่พบข่าวที่ตรงกับตัวกรอง", "ลองเปลี่ยนคำค้นหรือกดล้างตัวกรองเพื่อดูรายการทั้งหมด", "search");
    renderHomeNewsPreview();
    return;
  }



  newsListEl.innerHTML = `<div class="news-card-grid">${filteredItems.map(renderNewsCard).join("")}</div>`;

  newsListEl.querySelectorAll("[data-news-id]").forEach((card) => {
    const id = card.getAttribute("data-news-id");
    card.addEventListener("click", () => openNewsModal(id));
  });

  renderHomeNewsPreview();
  scheduleRecentNewsAutoPopup();
}

function renderNewsPager(total) {
  const pager = document.getElementById("newsPager");
  const totalPages = Math.max(1, Math.ceil(total / NEWS_PAGE_SIZE));
  newsCurrentPage = Math.min(Math.max(1, newsCurrentPage), totalPages);
  if (!pager) return;
  pager.hidden = total <= NEWS_PAGE_SIZE;
  pager.innerHTML = `
    <span>แสดง ${(newsCurrentPage - 1) * NEWS_PAGE_SIZE + 1}–${Math.min(total, newsCurrentPage * NEWS_PAGE_SIZE)} จาก ${total} รายการ</span>
    <nav aria-label="เปลี่ยนหน้าข่าวและประกาศ">
      <button class="pattern-page-button" type="button" data-news-page="prev" aria-label="ก่อนหน้า" title="ก่อนหน้า" ${newsCurrentPage === 1 ? "disabled" : ""}><span aria-hidden="true">‹</span></button>
      <span role="status" aria-live="polite">หน้า ${newsCurrentPage} / ${totalPages}</span>
      <button class="pattern-page-button" type="button" data-news-page="next" aria-label="ถัดไป" title="ถัดไป" ${newsCurrentPage === totalPages ? "disabled" : ""}><span aria-hidden="true">›</span></button>
    </nav>`;
  pager.querySelectorAll("[data-news-page]").forEach((button) => {
    button.addEventListener("click", () => {
      const action = button.dataset.newsPage;
      newsCurrentPage += action === "next" ? 1 : -1;
      renderNewsList();
      newsListEl.querySelector(".news-card-grid")?.classList.add("news-page-enter");
      const activeButton = pager.querySelector(`[data-news-page="${action}"]:not(:disabled)`)
        || pager.querySelector("button:not(:disabled)");
      activeButton?.focus({ preventScroll: true });
      const header = document.querySelector(".news-results-header");
      if (header) {
        header.classList.remove("news-page-enter");
        header.scrollIntoView({ block: "start", behavior: "instant" });
        // Restart the heading animation on every page change, including rapid clicks.
        void header.offsetWidth;
        header.classList.add("news-page-enter");
      }
    });
  });
}

function initNewsFilters() {
  if (newsFilterInitialized) return;

  const searchInput = document.getElementById("newsSearchInput");
  const yearFilter = document.getElementById("newsYearFilter");
  const categoryFilter = document.getElementById("newsCategoryFilter");
  const audienceFilter = document.getElementById("newsAudienceFilter");
  const sortSelect = document.getElementById("newsSortSelect");
  const resetButton = document.getElementById("newsSearchClear");

  if (!searchInput || !yearFilter || !categoryFilter || !audienceFilter || !sortSelect || !resetButton) return;

  const filterToggle = document.getElementById("newsFilterToggle");
  filterToggle?.addEventListener("click", () => {
    const expanded = filterToggle.getAttribute("aria-expanded") !== "true";
    filterToggle.setAttribute("aria-expanded", String(expanded));
    document.getElementById("newsAdvancedFilters")?.classList.toggle("is-expanded", expanded);
  });


  searchInput.addEventListener("input", () => {
    newsFilterState.query = searchInput.value.trim();
    renderNewsList();
  });
  yearFilter.addEventListener("change", () => {
    newsFilterState.year = yearFilter.value;
    renderNewsList();
  });
  categoryFilter.addEventListener("change", () => {
    newsFilterState.category = categoryFilter.value;
    renderNewsList();
  });
  audienceFilter.addEventListener("change", () => {
    newsFilterState.audience = audienceFilter.value;
    renderNewsList();
  });
  sortSelect.addEventListener("change", () => {
    newsFilterState.sort = sortSelect.value;
    renderNewsList();
  });
  resetButton.addEventListener("click", () => {
    newsFilterState.query = "";
    newsFilterState.year = "all";
    newsFilterState.category = "all";
    newsFilterState.audience = "all";
    newsFilterState.sort = "latest";
    searchInput.value = "";
    yearFilter.value = "all";
    categoryFilter.value = "all";
    audienceFilter.value = "all";
    sortSelect.value = "latest";
    renderNewsList();
    searchInput.focus();
  });
  newsFilterInitialized = true;
}

function syncNewsFilterOptions() {
  syncNewsFilterSelect("newsYearFilter", getUniqueNewsValues("year"), "ทั้งหมด");
  syncNewsFilterSelect("newsCategoryFilter", getUniqueNewsValues("category"), "ทั้งหมด");
  syncNewsFilterSelect("newsAudienceFilter", getUniqueNewsValues("audience"), "ทั้งหมด");

  const activeCount = [newsFilterState.year, newsFilterState.category, newsFilterState.audience].filter((value) => value !== "all").length + (newsFilterState.sort !== "latest" ? 1 : 0);
  const toggle = document.getElementById("newsFilterToggle");
  if (toggle) toggle.textContent = activeCount ? `ตัวกรอง (${activeCount})` : "ตัวกรอง";
  const searchInput = document.getElementById("newsSearchInput");
  const sortSelect = document.getElementById("newsSortSelect");
  if (searchInput && searchInput.value !== newsFilterState.query) {
    searchInput.value = newsFilterState.query;
  }
  if (sortSelect && sortSelect.value !== newsFilterState.sort) {
    sortSelect.value = newsFilterState.sort;
  }
}

function syncNewsFilterSelect(selectId, values, defaultLabel) {
  const select = document.getElementById(selectId);
  if (!select) return;

  const currentValue = select.value || "all";
  const optionsHtml = [
    `<option value="all">${defaultLabel}</option>`,
    ...values.map((value) => `<option value="${escapeNewsHtml(value)}">${escapeNewsHtml(value)}</option>`)
  ].join("");

  select.innerHTML = optionsHtml;

  const nextValue = values.includes(currentValue) ? currentValue : "all";
  select.value = nextValue;

  if (selectId === "newsYearFilter") newsFilterState.year = nextValue;
  if (selectId === "newsCategoryFilter") newsFilterState.category = nextValue;
  if (selectId === "newsAudienceFilter") newsFilterState.audience = nextValue;
}

function getUniqueNewsValues(field) {
  return Array.from(
    new Set(
      getVisibleNewsItems()
        .map((item) => (item[field] || "").toString().trim())
        .filter(Boolean)
    )
  ).sort((a, b) => b.localeCompare(a, "th"));
}

function getFilteredNewsItems() {
  const query = newsFilterState.query.toLowerCase();

  return getVisibleNewsItems().filter((item) => {
    if (newsFilterState.year !== "all" && (item.year || "").trim() !== newsFilterState.year) {
      return false;
    }
    if (newsFilterState.category !== "all" && (item.category || "").trim() !== newsFilterState.category) {
      return false;
    }
    if (newsFilterState.audience !== "all" && (item.audience || "").trim() !== newsFilterState.audience) {
      return false;
    }
    if (!query) return true;

    const haystack = [
      item.title,
      item.summary,
      item.category,
      item.audience,
      item.year,
      item.date
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(query);
  });
}

function getProcessedNewsItems() {
  const filteredItems = getFilteredNewsItems();
  return filteredItems.sort((a, b) => compareNewsItems(a, b, newsFilterState.sort));
}

function compareNewsItems(a, b, mode) {
  if (mode === "title") {
    return (a.title || "").localeCompare((b.title || ""), "th");
  }

  const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
  const timeA = parseNewsDate(a.date)?.getTime() || 0;
  const timeB = parseNewsDate(b.date)?.getTime() || 0;

  if (mode === "oldest") {
    if (timeA !== timeB) return timeA - timeB;
    return (a.title || "").localeCompare((b.title || ""), "th");
  }

  if (mode === "pinned" && pinDiff !== 0) {
    return pinDiff;
  }

  if (timeA !== timeB) {
    return timeB - timeA;
  }
  if (mode === "pinned" && pinDiff !== 0) {
    return pinDiff;
  }
  return (a.title || "").localeCompare((b.title || ""), "th");
}

function updateNewsFilterSummary(visibleCount, filteredCount, totalCount) {
  const summaryEl = document.getElementById("newsFilterSummary");
  if (!summaryEl) return;

  if (newsUsingCachedData) {
    summaryEl.textContent = `อัปเดตข่าวไม่สำเร็จ · แสดงข้อมูลที่เก็บไว้ ${visibleCount} รายการ กรุณาลองโหลดใหม่`;
    return;
  }

  if (!totalCount) {
    summaryEl.textContent = "ยังไม่มีข่าวให้แสดง";
    return;
  }

  if (filteredCount === totalCount) {
    summaryEl.textContent = `แสดงข่าวทั้งหมด ${totalCount} รายการ`;
    return;
  }

  if (visibleCount < filteredCount) {
    summaryEl.textContent = `พบ ${filteredCount} จากข่าวทั้งหมด ${totalCount} รายการ`;
    return;
  }

  summaryEl.textContent = `แสดง ${filteredCount} จาก ${totalCount} รายการ`;
}

function escapeNewsHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function openNewsModal(newsId) {
  if (!newsModalEl || !newsModalTitleEl || !newsModalBodyEl) return;
  const item = newsItems.find((n) => n.id === newsId);
  if (!item || !isNewsCurrentlyVisible(item)) return;

  newsModalTitleEl.textContent = item.title || "รายละเอียดข่าว/ประกาศ";

  const previewUrl = toPreviewUrl(item.previewUrl);
  const previewHtml = previewUrl
    ? `
      <div class="news-preview-frame is-loading" aria-busy="true">
        <div class="news-preview-loading" role="status">กำลังโหลดเอกสาร…</div>
        <iframe title="news-preview" allow="fullscreen"></iframe>
      </div>
    `
    : "";

  const downloadHtml = previewUrl
    ? `
      <div class="download-preview-actions">
        <a class="download-preview-open" target="_blank" rel="noopener noreferrer" href="${escapeNewsHtml(item.previewUrl)}">ดูไม่ได้? เปิดไฟล์ในแท็บใหม่</a>
        <a class="btn-primary download-preview-download" target="_blank" rel="noopener noreferrer" href="${escapeNewsHtml(toDownloadUrl(item.previewUrl, "download"))}">ดาวน์โหลดไฟล์</a>
      </div>
    `
    : "";

  newsModalEl.classList.toggle("news-text-only", !previewUrl);
  const newsDate = parseNewsDate(item.date);
  const dateLabel = newsDate
    ? newsDate.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" })
    : item.date || "";
  const subtitleEl = newsModalEl.querySelector("#newsModalSubtitle");
  if (subtitleEl) {
    subtitleEl.textContent = [dateLabel, item.year ? `ปีการศึกษา ${item.year}` : "", item.category, item.audience]
      .filter(Boolean).join(" · ");
    subtitleEl.hidden = !subtitleEl.textContent;
  }
  const summaryHtml = previewUrl
    ? (item.summary ? `<div class="news-preview-summary"><p class="news-card-summary">${escapeNewsHtml(item.summary)}</p></div>` : "")
    : `<p class="news-text-content${item.summary ? "" : " news-text-empty"}">${escapeNewsHtml(item.summary || "ไม่มีรายละเอียดเพิ่มเติมสำหรับประกาศนี้")}</p>`;

  newsModalBodyEl.classList.toggle("has-document-preview", Boolean(previewUrl));
  newsModalBodyEl.innerHTML = `
    ${summaryHtml}
    ${previewHtml}
    ${downloadHtml}
  `;

  const previewFrame = newsModalBodyEl.querySelector('.news-preview-frame');
  const previewIframe = previewFrame?.querySelector('iframe');
  if (previewIframe) {
    previewIframe.addEventListener('load', () => {
      previewFrame.classList.remove('is-loading');
      previewFrame.setAttribute('aria-busy', 'false');
      previewFrame.querySelector('.news-preview-loading')?.remove();
    }, { once: true });
    previewIframe.src = previewUrl;
  }

  openDialog(newsModalEl, { focusSelector: "#newsModalClose" });
}

function getNewsAutoPopupShownIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(NEWS_AUTO_POPUP_STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.map((id) => id.toString()) : [];
  } catch (err) {
    return [];
  }
}

function markNewsAutoPopupShown(newsId) {
  if (!newsId) return;
  try {
    const shownIds = getNewsAutoPopupShownIds();
    const nextIds = Array.from(new Set([newsId.toString(), ...shownIds])).slice(0, 30);
    localStorage.setItem(NEWS_AUTO_POPUP_STORAGE_KEY, JSON.stringify(nextIds));
  } catch (err) {
    // localStorage can be unavailable in private browsing; popup still works for the session.
  }
}

function getNewsAutoPopupDate(item) {
  return parseNewsDate(item?.date) || normalizeNewsStoredDate(item?.publishAt);
}

function getRecentNewsAutoPopupItem() {
  const cutoffMs = Date.now() - NEWS_AUTO_POPUP_RECENT_DAYS * 24 * 60 * 60 * 1000;
  const shownIds = getNewsAutoPopupShownIds();

  return getVisibleNewsItems()
    .filter((item) => {
      if (!item?.id || shownIds.includes(item.id.toString())) return false;
      const date = getNewsAutoPopupDate(item);
      return date && date.getTime() >= cutoffMs && date.getTime() <= Date.now();
    })
    .sort((a, b) => compareNewsItems(a, b, "latest"))[0];
}

function scheduleRecentNewsAutoPopup() {
  if (newsAutoPopupScheduled || newsAutoPopupShownThisSession) return;
  const item = getRecentNewsAutoPopupItem();
  if (!item) return;

  newsAutoPopupScheduled = true;
  window.setTimeout(() => {
    newsAutoPopupScheduled = false;
    if (newsAutoPopupShownThisSession) return;
    if (typeof getActiveDialog === "function" && getActiveDialog()) return;

    newsAutoPopupShownThisSession = true;
    markNewsAutoPopupShown(item.id);
    openNewsModal(item.id);
  }, 650);
}

function closeNewsModal() {
  if (!newsModalEl) return;
  closeDialog(newsModalEl);
}

function getHomeNewsItems(items, limit) {
  const latest = [...items].sort((a, b) => compareNewsItems(a, b, "latest"));
  const pinned = latest.find((item) => item.pinned);
  return [...(pinned ? [pinned] : []), ...latest.filter((item) => !item.pinned)].slice(0, limit);
}

function renderHomeNewsPreview() {
  const container = document.getElementById("homeNewsPreview");
  if (!container) return;
  const dots = document.getElementById("homeNewsDots");
  dots?.replaceChildren();
  container.onscroll = null;

  const filterKey = JSON.stringify(newsFilterState);
  if (filterKey !== newsPageFilterKey) newsCurrentPage = 1;
  newsPageFilterKey = filterKey;
  const visibleNewsItems = getVisibleNewsItems();

  if (!visibleNewsItems.length) {
    container.innerHTML = renderListEmptyState("ยังไม่มีข่าวใหม่", "เมื่อมีข่าวหรือประกาศใหม่จะแสดงที่นี่", "document");
    return;
  }

  const topNews = getHomeNewsItems(visibleNewsItems, HOME_NEWS_PREVIEW_LIMIT);
  container.innerHTML = topNews.map(renderNewsCard).join("");
  if (dots && topNews.length > 1) {
    const cards = Array.from(container.children);
    cards.forEach((card, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", `ข่าวที่ ${index + 1} จาก ${cards.length} ${topNews[index].title}`);
      button.setAttribute("aria-current", String(index === 0));
      button.addEventListener("click", () => {
        container.scrollTo({
          left: card.offsetLeft - cards[0].offsetLeft,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
        });
      });
      dots.append(button);
    });
    const syncDots = () => {
      const index = cards.reduce((nearest, card, i) => {
        const start = cards[0].offsetLeft + container.scrollLeft;
        return Math.abs(card.offsetLeft - start) < Math.abs(cards[nearest].offsetLeft - start) ? i : nearest;
      }, 0);
      Array.from(dots.children).forEach((button, i) => button.setAttribute("aria-current", String(i === index)));
    };
    container.onscroll = syncDots;
    syncDots();
  }
  container.querySelectorAll("[data-news-id]").forEach((card) => {
    card.addEventListener("click", () => openNewsModal(card.getAttribute("data-news-id")));
  });
}

// parse วันที่แบบง่าย ๆ (dd/mm/yyyy หรือ yyyy-mm-dd)
function parseNewsDate(text) {
  if (!text) return null;
  const s = text.toString().trim();
  if (!s) return null;

  let m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) {
    const day = parseInt(m[1], 10);
    const mon = parseInt(m[2], 10) - 1;
    const yr  = parseInt(m[3], 10);
    const d   = new Date(yr, mon, day);
    return isNaN(d.getTime()) ? null : d;
  }

  m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (m) {
    const yr  = parseInt(m[1], 10);
    const mon = parseInt(m[2], 10) - 1;
    const day = parseInt(m[3], 10);
    const d   = new Date(yr, mon, day);
    return isNaN(d.getTime()) ? null : d;
  }

  const direct = new Date(s);
  return isNaN(direct.getTime()) ? null : direct;
}
