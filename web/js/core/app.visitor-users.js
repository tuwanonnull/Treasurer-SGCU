(() => {
  const $ = id => document.getElementById(id);
  let generation = 0, cursor = null, more = false, busy = false, initialized = false, loaded = false;
  let rows = [], filters = {}, controller = null, timer = null, owner = null, pages = [], pageIndex = 0;
  let sortKey = null, sortDirection = 'asc';
  const collator = new Intl.Collator('th', {numeric: true, sensitivity: 'base'});
  const allowed = () => window.sgcuTourAccount?.().pages?.includes('visitor-stats-staff');
  function loading(active) {
    $('visitorUsersStatus').classList.toggle('is-loading', active);
    $('visitorUsersSkeleton').hidden = !active;
    $('visitorUsersTable').hidden = active;
    $('visitorUsersTable').setAttribute('aria-busy', String(active));
    if (active) {
      $('visitorUsersEmpty').hidden = true;
      $('visitorUsersPager').hidden = true;
    }
  }
  function clear() {
    generation++; controller?.abort(); clearTimeout(timer);
    rows = []; pages = []; pageIndex = 0; cursor = null; more = false; busy = false; loaded = false; owner = null;
    if (!$('visitorUsersBody')) return;
    loading(false); $('visitorUsersEmpty').hidden = true;
    $('visitorUsersBody').replaceChildren(); $('visitorUsersStatus').textContent = '';
    $('visitorUsersPager').hidden = true;
  }
  const date = value => value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' }) : '—';
  function render() {
    loading(false);
    $('visitorUsersBody').replaceChildren();
    const displayed = [...rows];
    if (sortKey) displayed.sort((a, b) => {
      const dates = ['createdAt', 'lastSignInAt'].includes(sortKey);
      const left = dates ? Date.parse(a[sortKey]) : a[sortKey];
      const right = dates ? Date.parse(b[sortKey]) : b[sortKey];
      const missing = value => dates ? !Number.isFinite(value) : !value;
      if (missing(left) || missing(right)) return Number(missing(left)) - Number(missing(right));
      const order = dates ? left - right : collator.compare(left, right);
      return (sortDirection === 'asc' ? order : -order) || collator.compare(a.uid, b.uid);
    });
    document.querySelectorAll('[data-user-sort]').forEach(th => {
      const active = th.dataset.userSort === sortKey;
      th.classList.toggle('sort-asc', active && sortDirection === 'asc');
      th.classList.toggle('sort-desc', active && sortDirection === 'desc');
      th.setAttribute('aria-sort', active ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none');
    });
    for (const row of displayed) {
      const tr = document.createElement('tr');
      const cell = text => { const td = document.createElement('td'); td.textContent = text; tr.append(td); return td; };
      const account = cell(row.displayName || 'ไม่ระบุชื่อ');
      const email = document.createElement('div'); email.className = 'panel-caption'; email.textContent = row.email || row.phoneNumber || 'ไม่ระบุอีเมล'; account.append(email);
      cell(date(row.createdAt)).dataset.label = 'สร้างบัญชีเมื่อ';
      cell(date(row.lastSignInAt)).dataset.label = 'เข้าสู่ระบบล่าสุด';
      const uid = cell(''); uid.dataset.label = 'User UID';
      const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'auth-uid-copy';
      copy.title = 'คลิกเพื่อคัดลอก UID'; copy.setAttribute('aria-label', `คัดลอก UID ${row.uid}`);
      const code = document.createElement('code'); code.textContent = row.uid; copy.append(code);
      const feedback = document.createElement('span'); feedback.className = 'auth-uid-feedback'; feedback.setAttribute('role', 'status');
      let feedbackTimer;
      copy.addEventListener('click', async () => {
        clearTimeout(feedbackTimer);
        try {
          await navigator.clipboard.writeText(row.uid);
          feedback.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg><span class="auth-uid-feedback-label">คัดลอกแล้ว</span>';
        }
        catch { feedback.textContent = 'คัดลอกไม่สำเร็จ'; }
        clearTimeout(feedbackTimer);
        feedbackTimer = setTimeout(() => { feedback.textContent = ''; }, 2000);
      }); uid.append(copy, feedback);
      $('visitorUsersBody').append(tr);
    }
    $('visitorUsersStatus').hidden = true;
    $('visitorUsersStatus').textContent = '';
    const filtered = !!(filters.search || filters.startDate || filters.endDate);
    $('visitorUsersTable').hidden = !rows.length;
    $('visitorUsersEmpty').hidden = !!rows.length;
    $('visitorUsersEmptyTitle').textContent = filtered ? 'ไม่พบบัญชีที่ตรงกับตัวกรอง' : 'ยังไม่มีบัญชีผู้เข้าใช้งาน';
    $('visitorUsersEmptyDescription').textContent = filtered ? 'ลองเปลี่ยนคำค้นหาหรือช่วงวันที่ เพื่อค้นหาบัญชีผู้เข้าใช้งาน' : 'บัญชีจะแสดงที่นี่เมื่อมีผู้ลงทะเบียนเข้าใช้งานระบบ';
    $('visitorUsersEmptyAction').hidden = !filtered;
    const start = pageIndex * 50, end = start + rows.length;
    const last = pages.at(-1);
    const total = last && !last.more ? (pages.length - 1) * 50 + last.rows.length : null;
    $('visitorUsersSummary').textContent = rows.length ? `แสดง ${start + 1}-${end}${total === null ? '' : ` จาก ${total}`} รายการ` : 'แสดง 0 รายการ';
    $('visitorUsersPage').textContent = `หน้า ${pageIndex + 1}${total === null ? '' : ` / ${Math.max(1, pages.length)}`}`;
    $('visitorUsersPager').hidden = !loaded || !rows.length;
    $('visitorUsersPrev').disabled = busy || pageIndex === 0;
    $('visitorUsersNext').disabled = busy || !more;
  }
  const today = () => new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  function readFilters() {
    const period = $('visitorUsersPeriod').value;
    $('visitorUsersCustomDates').hidden = period !== 'custom';
    let startDate = '', endDate = '';
    if (period === 'custom') {
      startDate = $('visitorUsersStart').value; endDate = $('visitorUsersEnd').value;
      if (!startDate || !endDate || startDate > endDate) throw Error('กรุณาเลือกวันเริ่มต้นและวันสิ้นสุดให้ถูกต้อง');
    } else if (period !== 'all') {
      endDate = today();
      const day = new Date(`${endDate}T00:00:00Z`); day.setUTCDate(day.getUTCDate() + 1 - Number(period));
      startDate = day.toISOString().slice(0,10);
    }
    return {search:$('visitorUsersSearch').value.trim(),dateField:$('visitorUsersDateField').value,startDate,endDate};
  }
  async function load(targetPage = 0, reset = true) {
    clearTimeout(timer);
    if (!allowed()) { clear(); return; }
    if (!reset && busy) return;
    controller?.abort(); controller = new AbortController();
    const id = ++generation, uid = window.sgcuAuth?.auth?.currentUser?.uid;
    owner = uid;
    const current = () => id === generation && uid === window.sgcuAuth?.auth?.currentUser?.uid && allowed();
    if (reset) { pages = []; pageIndex = 0; rows = []; loaded = false; more = false; $('visitorUsersBody').replaceChildren(); $('visitorUsersPager').hidden = true; }
    busy = true;
    loading(true);
    $('visitorUsersPrev').disabled = true; $('visitorUsersNext').disabled = true;
    $('visitorUsersStatus').hidden = false; $('visitorUsersStatus').textContent = 'กำลังโหลดบัญชีผู้เข้าใช้งาน…';
    try {
      if (reset) filters = readFilters();
      if (!window.sgcuVisitorUsers) throw Error('ระบบรายชื่อยังไม่พร้อม กรุณาลองอีกครั้ง');
      if (!pages[targetPage]) {
        let next = targetPage ? pages[targetPage - 1].cursor : null;
        const batchRows = []; let hasMore = false;
        do {
          const result = await window.sgcuVisitorUsers.read({...filters, cursor:next, pageSize:50 - batchRows.length}, controller.signal);
          if (!current()) return;
          batchRows.push(...result.rows); hasMore = result.more;
          if (hasMore && (!result.cursor || result.cursor === next)) throw Error('โหลดหน้าถัดไปไม่สำเร็จ กรุณารีเฟรช');
          next = result.cursor;
        } while (batchRows.length < 50 && hasMore);
        if (!batchRows.length && targetPage > 0) {
          pages[targetPage - 1].more = false;
          targetPage--;
        } else pages[targetPage] = {rows:batchRows,cursor:next,more:hasMore};
      }
      pageIndex = targetPage; ({rows,cursor,more} = pages[pageIndex]); loaded = true; busy = false; render();
    } catch (error) {
      if (!current() || error.name === 'AbortError') return;
      busy = false;
      loading(false);
      if (loaded) render();
      else $('visitorUsersTable').hidden = true;
      $('visitorUsersStatus').hidden = false;
      $('visitorUsersStatus').textContent = error.message || 'โหลดรายชื่อบัญชีไม่สำเร็จ กรุณาลองใหม่';
    }
  }
  document.addEventListener('DOMContentLoaded', () => {
    if (!$('visitorUsersView') || initialized) return;
    initialized = true;
    document.querySelectorAll('[data-visitor-view]').forEach(button => button.addEventListener('click', () => {
      const users = button.dataset.visitorView === 'users';
      $('visitorOverviewView').hidden = users; $('visitorUsersView').hidden = !users;
      $('visitorUpdateMeta').style.visibility = users ? 'hidden' : '';
      $('visitorUsersDescription').style.visibility = users ? '' : 'hidden';
      document.querySelectorAll('[data-visitor-view]').forEach(item => {
        item.classList.toggle('is-active', item === button); item.setAttribute('aria-pressed', String(item === button));
      });
      if (users && !loaded && !busy) void load();
    }));
    document.querySelectorAll('[data-user-sort]').forEach(th => th.addEventListener('click', () => {
      const key = th.dataset.userSort;
      sortDirection = sortKey === key ? (sortDirection === 'asc' ? 'desc' : 'asc') : (['createdAt', 'lastSignInAt'].includes(key) ? 'desc' : 'asc');
      sortKey = key;
      if (loaded && !busy) render();
    }));
    $('visitorUsersFilters').addEventListener('submit', event => { event.preventDefault(); void load(); });
    for (const id of ['visitorUsersDateField','visitorUsersPeriod','visitorUsersStart','visitorUsersEnd']) $(id).addEventListener('change', () => void load());
    $('visitorUsersSearch').addEventListener('input', () => {
      clear(); loading(true); $('visitorUsersStatus').hidden = false; $('visitorUsersStatus').textContent = 'กำลังค้นหาบัญชี…';
      timer = setTimeout(() => void load(), 300);
    });
    $('visitorUsersRefresh').addEventListener('click', () => void load());
    $('visitorUsersPrev').addEventListener('click', () => { if (pageIndex > 0) void load(pageIndex - 1, false); });
    $('visitorUsersNext').addEventListener('click', () => { if (more) void load(pageIndex + 1, false); });
    $('visitorUsersEmptyAction').addEventListener('click', () => {
      $('visitorUsersSearch').value = ''; $('visitorUsersPeriod').value = 'all';
      $('visitorUsersStart').value = ''; $('visitorUsersEnd').value = ''; void load();
    });
    $('visitorUsersReset').addEventListener('click', () => {
      $('visitorUsersSearch').value = ''; $('visitorUsersPeriod').value = '30'; $('visitorUsersDateField').value = 'lastSignInAt';
      $('visitorUsersStart').value = ''; $('visitorUsersEnd').value = ''; void load();
    });
  });
  for (const event of ['sgcu:auth-state', 'sgcu:staff-auth-updated']) window.addEventListener(event, () => {
    if (!allowed() || owner !== window.sgcuAuth?.auth?.currentUser?.uid) clear();
  });
})();
