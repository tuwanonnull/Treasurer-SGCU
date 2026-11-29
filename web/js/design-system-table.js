/* Local fixtures only: no Firebase, fetch, or stored preferences. */
(() => {
  const fixtures = [
    ['เปิดโลกกิจกรรมนิสิต', 'องค์การบริหารสโมสรนิสิต', 185000, 'approved'],
    ['ค่ายอาสาพัฒนาชุมชน', 'ชมรมอาสาพัฒนา', 78000, 'reviewing'],
    ['เวทีแลกเปลี่ยนความคิดเห็นนิสิต', 'สภานิสิต', 24500, 'pending'],
    ['เทศกาลดนตรีเพื่อสังคม', 'ชมรมดนตรี', 92000, 'approved'],
    ['นิทรรศการศิลปะและวัฒนธรรมร่วมสมัยของนิสิต', 'ชมรมศิลปะ', 45600.5, 'draft'],
    ['การแข่งขันกีฬาสานสัมพันธ์', 'ชมรมกีฬา', 120000, 'pending'],
    ['อบรมผู้นำกิจกรรมนิสิต', 'องค์การบริหารสโมสรนิสิต', 36000, 'approved'],
    ['ดนตรีในสวน', 'ชมรมดนตรี', 18000, 'rejected'],
    ['กิจกรรมรับฟังเสียงนิสิต', 'สภานิสิต', 8500, 'reviewing'],
    ['ศิลปะเพื่อชุมชน', 'ชมรมศิลปะ', 27500, 'approved'],
    ['เดินวิ่งเพื่อสุขภาพ', 'ชมรมกีฬา', 64000, 'pending'],
    ['อาสาพัฒนาห้องสมุดชุมชน', 'ชมรมอาสาพัฒนา', 32000, 'draft'],
    ['งานต้อนรับนิสิตใหม่', 'องค์การบริหารสโมสรนิสิต', 250000, 'reviewing'],
    ['เสวนาสิทธินิสิต', 'สภานิสิต', 12500, 'approved'],
    ['กิจกรรมแลกเปลี่ยนเครื่องดนตรี', 'ชมรมดนตรี', 0, 'draft'],
    ['กีฬาสัมพันธ์ชุมชน', 'ชมรมกีฬา', 48000, 'approved'],
  ].map(([name, organization, budget, status], index) => ({
    id: `SGCU-069-${String(index + 1).padStart(3, '0')}`, name, organization, budget,
    year: index < 12 ? '2569' : '2568',
    orgGroup: organization.includes('ชมรม') ? 'ชมรม' : 'องค์กรนิสิต',
    statusMain: { approved: 'อนุมัติโครงการ', reviewing: 'เสนอที่ประชุมนายก', pending: 'รอการอนุมัติ', rejected: 'ยกเลิกโครงการ', draft: 'รอการอนุมัติ' }[status],
    statusClose: [0, 3, 9].includes(index) ? 'ส่งกิจการนิสิตเรียบร้อย' : index === 1 ? 'อยู่ระหว่างตรวจเอกสารปิดโครงการ' : '',
    statusCloseDecree: index === 0 ? 'โครงการรับเงินแล้ว' : [3, 9].includes(index) ? 'ปิดโครงการเรียบร้อย' : '',
    daysToDeadline: [0, 1, 3, 9].includes(index) ? -10 : 20,
  }));
  // Mirrors getDisplayStatusForList in app.project-ui.js; fixtures cover approval and closure states in UI tests.
  function displayStatus(row) {
    if (row.daysToDeadline < 0) {
      if (row.statusClose === 'ส่งกิจการนิสิตเรียบร้อย' && row.statusCloseDecree && row.statusCloseDecree !== 'รอปิดโครงการ') return row.statusCloseDecree;
      if (row.statusClose) return row.statusClose;
    }
    return row.statusMain || 'รอการอนุมัติ';
  }
  const closed = row => row.statusClose === 'ส่งกิจการนิสิตเรียบร้อย' || ['ปิดโครงการเรียบร้อย', 'โครงการรับเงินแล้ว', 'โครงการคืนเงินแล้ว'].includes(row.statusCloseDecree);
  const approved = row => row.statusMain === 'อนุมัติโครงการ';
  const $ = id => document.getElementById(id);
  const money = value => new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const badge = row => {
    const tone = row.daysToDeadline < 0 && row.statusClose ? (row.statusCloseDecree ? 'approved' : 'pending') : approved(row) ? 'approved' : row.statusMain === 'ยกเลิกโครงการ' ? 'rejected' : 'pending';
    return `<span class="project-status" data-status="${tone}">${escape(displayStatus(row))}</span>`;
  };
  const action = row => `<button type="button" class="detail-button project-name-button" data-detail="${row.id}" aria-label="ดูรายละเอียด ${escape(row.name)}">${escape(row.name)}</button>`;
  let page = 1;
  let sortKey = 'id';
  let direction = 'desc';
  let detailTrigger;
  let matchingRows = [];
  for (const group of [...new Set(fixtures.map(row => row.orgGroup))]) $('group').add(new Option(group, group));
  function syncOrganizations() {
    const current = $('organization').value;
    const orgs = [...new Set(fixtures.filter(row => (!$('year').value || row.year === $('year').value) && (!$('group').value || row.orgGroup === $('group').value)).map(row => row.organization))].sort((a,b) => a.localeCompare(b, 'th'));
    $('organization').replaceChildren(new Option('ทุกฝ่าย / ทุกชมรม', ''));
    orgs.forEach(org => $('organization').add(new Option(org, org)));
    if (orgs.includes(current)) $('organization').value = current;
  }
  syncOrganizations();
  function render() {
    const scenario = $('scenario').value;
    const query = $('search').value.trim().toLocaleLowerCase('th');
    const matching = (scenario === 'ready' ? fixtures : []).filter(row =>
      (!query || `${row.name} ${row.id} ${row.organization} ${row.orgGroup} ${row.statusMain} ${displayStatus(row)}`.toLocaleLowerCase('th').includes(query)) &&
      (!$('organization').value || row.organization === $('organization').value) &&
      (!$('year').value || row.year === $('year').value) &&
      (!$('group').value || row.orgGroup === $('group').value)
    ).sort((a, b) => {
      const comparison = sortKey === 'budget' ? a.budget - b.budget : (sortKey === 'status' ? displayStatus(a) : a[sortKey]).localeCompare(sortKey === 'status' ? displayStatus(b) : b[sortKey], 'th');
      return (direction === 'asc' ? comparison : -comparison) || a.id.localeCompare(b.id);
    });
    matchingRows = matching;
    $('export').disabled = !matching.length;
    const size = Number($('page-size').value);
    const pages = Math.max(1, Math.ceil(matching.length / size));
    page = Math.min(page, pages);
    const visible = matching.slice((page - 1) * size, page * size);
    const unavailable = scenario === 'loading' || scenario === 'error';
    $('metric-count').textContent = unavailable ? '—' : `${matching.length} โครงการ`;
    $('metric-total').textContent = unavailable ? '—' : money(matching.reduce((sum, row) => sum + row.budget, 0));
    $('metric-approved').textContent = unavailable ? '—' : `${matching.filter(approved).length} โครงการ`;
    $('metric-pending').textContent = unavailable ? '—' : `${matching.filter(row => !closed(row) && row.statusMain !== 'ยกเลิกโครงการ').length} โครงการ`;
    $('metric-closed').textContent = unavailable ? '—' : `${matching.filter(closed).length} โครงการ`;
    $('results').textContent = scenario === 'loading' ? 'กำลังโหลดรายการโครงการ…' : scenario === 'error' ? 'โหลดรายการไม่สำเร็จ' : matching.length ? `แสดง ${(page - 1) * size + 1}–${Math.min(page * size, matching.length)} จาก ${matching.length} โครงการ · บาท` : 'แสดง 0 โครงการ';
    $('component-result').textContent = $('results').textContent;
    $('data-view').hidden = !matching.length;
    $('data-view').setAttribute('aria-busy', String(scenario === 'loading'));
    $('rows').innerHTML = visible.map(row => `<tr data-row="${row.id}"><td><span class="project-code">${row.id}</span></td><td>${action(row)}<span class="project-org">${escape(row.organization)}</span></td><td>${badge(row)}</td><td class="numeric">${money(row.budget)}</td></tr>`).join('');
    $('mobile-list').innerHTML = visible.map(row => `<article class="project-mobile-card"><header><span class="project-id">${row.id}</span></header><h3>${action(row)}</h3><p>${escape(row.organization)}</p><div class="mobile-card-bottom">${badge(row)}<strong>${money(row.budget)} บาท</strong></div></article>`).join('');
    document.querySelectorAll('th[data-key]').forEach(th => {
      th.setAttribute('aria-sort', th.dataset.key === sortKey ? (direction === 'asc' ? 'ascending' : 'descending') : 'none');
      th.querySelector('span').textContent = th.dataset.key === sortKey ? (direction === 'asc' ? '↑' : '↓') : '↕';
    });
    $('previous').disabled = page === 1 || !matching.length;
    $('next').disabled = page === pages || !matching.length;
    $('page-info').textContent = matching.length ? `หน้า ${page} / ${pages}` : 'หน้า 0 / 0';
    $('state-panel').hidden = matching.length > 0;
    const states = {
      loading: ['กำลังโหลดโครงการ', 'โปรดรอสักครู่ ระบบกำลังเตรียมรายการ', 'แสดงข้อมูลตัวอย่าง'],
      empty: ['ยังไม่มีโครงการ', 'เมื่อมีโครงการ รายการและงบประมาณจะปรากฏที่นี่', 'แสดงข้อมูลตัวอย่าง'],
      error: ['โหลดข้อมูลไม่สำเร็จ', 'ลองโหลดอีกครั้งเพื่อดูรายการโครงการ', 'ลองอีกครั้ง'],
      ready: ['ไม่พบโครงการที่ตรงกัน', 'ลองเปลี่ยนคำค้นหรือเลือกตัวกรองให้น้อยลง', 'ล้างตัวกรอง'],
    };
    const [title, copy, button] = states[scenario];
    $('state-title').textContent = title;
    $('state-copy').textContent = copy;
    $('state-action').textContent = button;
  }
  function reset() { $('search').value = ''; $('organization').value = ''; $('year').value = ''; $('group').value = ''; syncOrganizations(); page = 1; render(); }
  for (const id of ['search', 'organization', 'year', 'group', 'page-size', 'scenario']) {
    $(id).addEventListener(id === 'search' ? 'input' : 'change', () => { if (id === 'year' || id === 'group') syncOrganizations(); page = 1; render(); });
  }
  $('reset').addEventListener('click', reset);
  $('sort').addEventListener('change', () => { [sortKey, direction] = $('sort').value.split(':'); page = 1; render(); });
  document.querySelectorAll('[data-sort]').forEach(button => button.addEventListener('click', () => {
    direction = sortKey === button.dataset.sort && direction === 'asc' ? 'desc' : 'asc';
    sortKey = button.dataset.sort;
    const value = `${sortKey}:${direction}`;
    if (![...$('sort').options].some(option => option.value === value)) $('sort').add(new Option('ชื่อโครงการ ฮ–ก', value));
    $('sort').value = value;
    page = 1;
    render();
  }));
  $('previous').addEventListener('click', () => { page--; render(); });
  $('next').addEventListener('click', () => { page++; render(); });
  $('state-action').addEventListener('click', () => {
    if ($('scenario').value === 'ready') reset();
    else { $('scenario').value = 'ready'; page = 1; render(); }
  });
  function openDetail(row, trigger) {
    detailTrigger = trigger;
    $('detail-title').textContent = row.name;
    $('detail-id').textContent = row.id;
    $('detail-fields').innerHTML = `<dt>ปีการศึกษา</dt><dd>${row.year}</dd><dt>ประเภทองค์กร</dt><dd>${escape(row.orgGroup)}</dd><dt>ฝ่าย / ชมรม</dt><dd>${escape(row.organization)}</dd><dt>งบประมาณ</dt><dd>${money(row.budget)} บาท</dd><dt>สถานะอนุมัติ</dt><dd>${escape(row.statusMain)}</dd><dt>สถานะปิดโครงการ</dt><dd>${escape(row.statusClose || "ยังไม่เริ่มดำเนินการ")}</dd><dt>ฎีกาปิดโครงการ</dt><dd>${escape(row.statusCloseDecree || "—")}</dd>`;
    $('details').showModal();
  }
  $('data-view').addEventListener('click', event => {
    const trigger = event.target.closest('[data-detail]') || event.target.closest('[data-row]')?.querySelector('[data-detail]');
    if (!trigger || window.getSelection()?.toString()) return;
    openDetail(fixtures.find(item => item.id === trigger.dataset.detail), trigger);
  });
  $('open-detail-sample').addEventListener('click', event => openDetail(fixtures[0], event.currentTarget));
  $('export').addEventListener('click', () => {
    const cell = value => '"' + String(value).replace(/"/g, '""') + '"';
    const csv = [['รหัสโครงการ', 'ชื่อโครงการ', 'ฝ่าย / ชมรม', 'ปีการศึกษา', 'ประเภทองค์กร', 'สถานะ', 'งบประมาณ (บาท)'], ...matchingRows.map(row => [row.id, row.name, row.organization, row.year, row.orgGroup, displayStatus(row), row.budget.toFixed(2)])].map(row => row.map(cell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'project-status-demo.csv'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $('close-detail').addEventListener('click', () => $('details').close());
  $('details').addEventListener('close', () => detailTrigger?.focus());
  const system = matchMedia('(prefers-color-scheme: dark)');
  function theme() { document.documentElement.dataset.theme = $('theme').value === 'system' ? (system.matches ? 'dark' : 'light') : $('theme').value; }
  $('theme').addEventListener('change', theme);
  system.addEventListener('change', theme);
  const fonts = {
    kanit: '"Kanit", sans-serif',
    noto: '"Noto Sans Thai", sans-serif',
    system: 'system-ui, "Leelawadee UI", Tahoma, sans-serif',
  };
  const applyFont = () => { document.documentElement.style.setProperty('--font-body', fonts[$('font').value]); };
  $('font').addEventListener('change', applyFont);
  document.querySelectorAll('input[name="density"]').forEach(input => input.addEventListener('change', () => {
    document.body.dataset.density = input.value;
  }));
  $('show-summary').addEventListener('change', () => {
    document.body.dataset.summary = $('show-summary').checked ? 'visible' : 'hidden';
  });
  const guides = {
    all: 'เลือกดูทีละส่วน หรือดูทั้งหน้าเพื่อตรวจการจัดวางร่วมกัน',
    filters: 'ลองเลือกปี ประเภทองค์กร ฝ่าย/ชมรม และคำค้น · X ล้างทุกตัวกรอง',
    summary: 'ตรวจตัวเลข หน่วย และลำดับความสำคัญ · ยอดใช้ตัวกรองที่เลือกไว้',
    table: 'ตรวจหัวตาราง ชื่อโครงการ สถานะ และจำนวนเงิน · กดชื่อเพื่อเปิดรายละเอียด',
    controls: 'ลองเรียงข้อมูล ส่งออก CSV และเปลี่ยนหน้า · ใช้ผลกรองชุดเดียวกับตาราง',
    detail: 'ตรวจรายละเอียดในหน้าต่างจริง รวมการเลื่อน การปิด และการใช้คีย์บอร์ด',
  };
  function showComponent() {
    const part = $('component-view').value;
    document.body.dataset.component = part;
    $('component-guide').textContent = guides[part];
    $('component-result').hidden = part !== 'filters';
    $('detail-sample').hidden = part !== 'detail';
    history.replaceState(null, '', part === 'all' ? location.pathname + location.search : '#part=' + part);
  }
  const initialPart = new URLSearchParams(location.hash.slice(1)).get('part');
  if (Object.hasOwn(guides, initialPart)) $('component-view').value = initialPart;
  $('component-view').addEventListener('change', showComponent);
  showComponent();
  applyFont();
  theme();
  render();
})();
