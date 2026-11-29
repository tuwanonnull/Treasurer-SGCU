/* Isolated catalog: no authentication, database, or saved user preferences. */
(() => {
  const picker = document.getElementById('ds-theme');
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    document.documentElement.dataset.theme = picker.value === 'system'
      ? (system.matches ? 'dark' : 'light') : picker.value;
  };
  picker.addEventListener('change', apply);
  system.addEventListener('change', apply);
  apply();
  for (const step of [1, 2, 3, 4, 5, 6, 8]) {
    const item = document.createElement('div');
    const label = document.createElement('code');
    label.textContent = `--space-${step}`;
    const bar = document.createElement('span');
    bar.style.width = `var(--space-${step})`;
    item.append(label, bar, `${step * 4}px`);
    document.getElementById('ds-spacing').append(item);
  }
  document.querySelectorAll('[data-demo]').forEach(button => {
    button.addEventListener('click', () => {
      document.getElementById('ds-feedback').textContent = button.dataset.demo;
    });
  });
  document.getElementById('ds-font').addEventListener('change', event => {
    document.documentElement.style.setProperty('--font-body', `"${event.target.value}", sans-serif`);
  });
  const loadingButton = document.getElementById('ds-loading-button');
  loadingButton.addEventListener('click', () => {
    loadingButton.disabled = true;
    loadingButton.setAttribute('aria-busy', 'true');
    loadingButton.textContent = 'กำลังบันทึก…';
    document.getElementById('ds-feedback').textContent = 'กำลังบันทึกข้อมูลตัวอย่าง';
    setTimeout(() => {
      loadingButton.disabled = false;
      loadingButton.removeAttribute('aria-busy');
      loadingButton.textContent = 'ลองสถานะกำลังบันทึก';
      document.getElementById('ds-feedback').textContent = 'บันทึกตัวอย่างแล้ว ไม่มีการส่งข้อมูลจริง';
    }, 1200);
  });
  const search = document.getElementById('ds-search');
  const searchResult = document.getElementById('ds-search-result');
  search.addEventListener('input', () => { searchResult.textContent = search.value ? `คำค้นตัวอย่าง: ${search.value}` : 'ยังไม่มีคำค้น'; });
  document.getElementById('ds-clear').addEventListener('click', () => { search.value = ''; searchResult.textContent = 'ล้างคำค้นแล้ว'; search.focus(); });
  const project = document.getElementById('ds-project');
  const error = document.getElementById('ds-project-error');
  project.addEventListener('input', () => {
    if (project.value.trim()) { project.removeAttribute('aria-invalid'); error.hidden = true; }
    document.getElementById('ds-form-result').textContent = '';
  });
  document.getElementById('ds-form').addEventListener('submit', event => {
    event.preventDefault();
    const valid = Boolean(project.value.trim());
    error.hidden = valid;
    project.setAttribute('aria-invalid', String(!valid));
    document.getElementById('ds-form-result').textContent = valid ? 'ข้อมูลตัวอย่างครบแล้ว ไม่มีการส่งข้อมูลจริง' : 'ตรวจชื่อโครงการก่อนดำเนินการ';
    if (!valid) project.focus();
  });
  const toggle = document.getElementById('ds-toggle');
  toggle.addEventListener('change', () => {
    document.getElementById('ds-toggle-content').hidden = !toggle.checked;
    document.getElementById('ds-toggle-status').textContent = toggle.checked ? 'เปิดการแสดงข้อมูลเพิ่มเติม' : 'ปิดการแสดงข้อมูลเพิ่มเติม';
  });
  const card = document.getElementById('ds-project-card');
  const detail = document.getElementById('ds-item-detail');
  card.addEventListener('click', () => detail.showModal());
  document.getElementById('ds-close-item').addEventListener('click', () => detail.close());
  detail.addEventListener('close', () => card.focus());
  document.querySelectorAll('#segmented input').forEach(input => {
    input.addEventListener('change', () => {
      const values = [...document.querySelectorAll('#segmented input:checked')].map(option => option.value);
      document.getElementById('ds-segment-result').textContent = 'ตัวอย่าง: ' + values.join(' · ');
    });
  });
})();
