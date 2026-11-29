/* Project-scoped receipt documents. Form data stays in this dialog only. */
const PROJECT_RECEIPT_TITLES = {
  voucher: "ใบสำคัญรับเงิน",
  certificate: "ใบรับรองแทนใบเสร็จ"
};

function receiptSubmissionNotice(type) {
  const attachments = type === "voucher"
    ? "<li>สำเนาบัตรประชาชนที่ลงลายมือชื่อรับรองสำเนาถูกต้องด้วยลายมือจริง ห้ามใช้ลายเซ็นอิเล็กทรอนิกส์</li><li>สลิปโอนเงิน</li>"
    : "<li>เอกสารประกอบการจ่ายเงิน</li>";
  return `<aside class="receipt-submission-notice" aria-label="ข้อควรทราบก่อนส่งเอกสาร">
    <strong>ก่อนส่ง${PROJECT_RECEIPT_TITLES[type]}</strong>
    <p>เอกสารต้องลงลายมือชื่อจริง ห้ามใช้ลายเซ็นอิเล็กทรอนิกส์</p>
    <p>กรุณาแนบเอกสารต่อไปนี้พร้อมส่ง:</p><ul>${attachments}</ul>
  </aside>`;
}

function receiptEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}

function receiptSatang(value) {
  const text = String(value).trim();
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(text)) throw new Error("กรุณาระบุจำนวนเงินเป็นตัวเลขไม่เกิน 999,999,999.99 บาท และทศนิยมไม่เกิน 2 ตำแหน่ง");
  const [baht, fraction = ""] = text.split(".");
  const amount = Number(baht) * 100 + Number(fraction.padEnd(2, "0"));
  if (amount <= 0) throw new Error("จำนวนเงินแต่ละรายการต้องมากกว่า 0 บาท");
  return amount;
}

function receiptBahtText(satang) {
  if (!Number.isSafeInteger(satang) || satang < 0) throw new Error("จำนวนเงินไม่ถูกต้อง");
  const digits = ["", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
  function read(n, followsMillions = false) {
    if (n >= 1000000) {
      return read(Math.floor(n / 1000000)) + "ล้าน" + read(n % 1000000, true);
    }
    const text = String(n);
    return [...text].map((ch, index) => {
      const d = Number(ch), position = text.length - index - 1;
      if (!d) return "";
      if (position === 0 && d === 1 && (n > 1 || followsMillions)) return "เอ็ด";
      if (position === 1) return (d === 1 ? "" : d === 2 ? "ยี่" : digits[d]) + "สิบ";
      return digits[d] + ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"][position];
    }).join("");
  }
  const baht = Math.floor(satang / 100), fraction = satang % 100;
  return (baht ? read(baht) : "ศูนย์") + "บาท" + (fraction ? read(fraction) + "สตางค์" : "ถ้วน");
}

function receiptMoney(satang) {
  return (satang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function receiptDate(value, long = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("กรุณาระบุวันที่ให้ครบถ้วน");
  const date = new Date(value + "T12:00:00+07:00");
  if (!Number.isFinite(date.getTime()) || date.toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" }) !== value) throw new Error("วันที่ไม่ถูกต้อง");
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok", day: "numeric", month: long ? "long" : "numeric", year: "numeric"
  }).format(date);
}

function receiptProjectDate(value) {
  const text = String(value ?? "").trim();
  let parts = text.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (!parts) {
    const dayFirst = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
    if (dayFirst) parts = [text, dayFirst[3], dayFirst[2], dayFirst[1]];
  }
  let iso;
  if (parts) {
    let year = Number(parts[1]);
    if (year < 100) year += 2000;
    if (year >= 2400) year -= 543;
    iso = `${year}-${parts[2].padStart(2, "0")}-${parts[3].padStart(2, "0")}`;
  } else {
    const parsed = parseProjectDate(value);
    if (!parsed) throw new Error("ข้อมูลวันที่โครงการไม่ครบถ้วนหรือไม่ถูกต้อง กรุณาติดต่อผู้ดูแลโครงการ");
    iso = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
  }
  receiptDate(iso);
  return iso;
}

function receiptDateRange(project) {
  const issues = [];
  const read = (value, label) => {
    if (!String(value ?? "").trim() || String(value).trim() === "-") {
      issues.push(`ยังไม่มี${label}`);
      return null;
    }
    try { return receiptProjectDate(value); } catch {
      issues.push(`${label}ไม่ถูกต้อง`);
      return null;
    }
  };
  const min = read(project.approveDate, "วันที่อนุมัติ");
  const max = read(project.lastWorkDate, "วันปฏิบัติงานสุดท้าย");
  if (issues.length) throw new Error(`${issues.join(" และ ")} กรุณาติดต่อผู้ดูแลโครงการ`);
  if (min > max) throw new Error("วันที่อนุมัติอยู่หลังวันปฏิบัติงานสุดท้าย กรุณาติดต่อผู้ดูแลโครงการ");
  return { min, max };
}

function validateReceiptDate(value, range) {
  receiptDate(value);
  if (value < range.min || value > range.max) {
    throw new Error(`วันที่ต้องอยู่ในช่วงวันที่อนุมัติ ${receiptDate(range.min)} ถึงวันปฏิบัติงานสุดท้าย ${receiptDate(range.max)}`);
  }
}

function receiptProjectUnit(project) {
  return [project.orgName, project.name].map((value) => String(value || "").trim()).filter(Boolean).join(" ");
}

function resolveProjectReceiptTemplate(project) {
  const group = String(project.orgGroup || "").trim();
  const name = String(project.orgName || "").trim();
  // The project's affiliation is authoritative; only fall back when it is absent.
  const affiliation = group && group !== "-" ? group : name;
  if (["องค์การบริหารสโมสรนิสิต", "องค์การบริหารสโมสรนิสิตจุฬาฯ", "สภานิสิต", "องค์การบริหารสโมสรนิสิต, สภานิสิต"].includes(affiliation)) {
    return { key: "objor", label: "อบจ. — ไม่มีอาจารย์ที่ปรึกษา", available: true,
      note: "กำหนดตามสังกัดโครงการ ใช้แบบฟอร์ม อบจ. ไม่มีช่องลงนามอาจารย์ที่ปรึกษา" };
  }
  if (affiliation.startsWith("ชมรม")) {
    return { key: "club", label: "ชมรม", available: true, note: "" };
  }
  return { key: "unavailable", label: affiliation || "ยังไม่ระบุสังกัด", available: false,
    note: affiliation ? "ยังไม่มีแบบฟอร์มสำหรับสังกัดนี้" : "โครงการยังไม่มีข้อมูลสังกัด จึงยังสร้างเอกสารไม่ได้" };
}

function mountProjectDocuments(panel, project) {
  panel.innerHTML = `
    <div class="project-document-header">
    <div class="project-document-selector">
    <div class="project-document-types" role="group" aria-label="เลือกประเภทเอกสาร">
      ${Object.entries(PROJECT_RECEIPT_TITLES).map(([type, title]) => `<button type="button" class="project-document-type" data-receipt-type="${type}" aria-pressed="false">
        <span class="project-document-type-title">${title}</span>
        <span class="project-document-type-description">${type === "voucher" ? "ให้ผู้รับเงินลงนามเป็นหลักฐานการรับเงิน" : "ให้ผู้ซื้อ / ผู้จ้างลงนามรับรองการจ่ายเงิน"}</span>
        <span class="project-document-type-action" aria-hidden="true">เลือกเอกสารนี้ <span>→</span></span>
      </button>`).join("")}
    </div>
    </div>
    </div>
    <div class="project-document-body" data-receipt-body hidden>
    <div class="project-document-body-header">
      <h3>เอกสารประกอบการเบิกจ่าย</h3>
      <button type="button" class="project-document-collapse" data-receipt-collapse aria-label="ย่อแบบฟอร์มเอกสาร" title="ย่อแบบฟอร์ม" aria-expanded="false"><span aria-hidden="true">×</span></button>
    </div>
    <div class="project-document-guidance">
    <p class="project-document-mobile-description" data-receipt-description aria-live="polite">เลือกประเภทเอกสารเพื่อเริ่มกรอกข้อมูล</p>
    <p class="project-document-download-hint">แนะนำให้ดาวน์โหลดเอกสารผ่านคอมพิวเตอร์ (PC/Desktop)</p>
    </div>
    <div data-receipt-editor></div>
    </div>`;
  const editor = panel.querySelector("[data-receipt-editor]");
  const body = panel.querySelector("[data-receipt-body]");
  const collapse = panel.querySelector("[data-receipt-collapse]");
  let bodyAnimation;
  function animateBody(startHeight, startOpacity, opening) {
    bodyAnimation?.cancel();
    bodyAnimation = null;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !body.animate) {
      body.hidden = !opening;
      return Promise.resolve(true);
    }
    const endHeight = opening ? body.getBoundingClientRect().height : 0;
    const animation = body.animate([
      { height: `${startHeight}px`, opacity: startOpacity, overflow: "hidden" },
      { height: `${endHeight}px`, opacity: opening ? 1 : 0, overflow: "hidden" }
    ], { duration: 260, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "both" });
    bodyAnimation = animation;
    return animation.finished.then(() => {
      if (bodyAnimation !== animation) return false;
      body.hidden = !opening;
      bodyAnimation = null;
      animation.cancel();
      return true;
    }, () => false);
  }
  collapse.addEventListener("click", () => {
    const height = body.getBoundingClientRect().height;
    const opacity = getComputedStyle(body).opacity;
    const selected = panel.querySelector('[data-receipt-type][aria-pressed="true"]');
    selected?.focus({ preventScroll: true });
    collapse.setAttribute("aria-expanded", "false");
    panel.querySelectorAll("[data-receipt-type]").forEach(button => button.setAttribute("aria-pressed", "false"));
    body.inert = true;
    animateBody(height, opacity, false);
  });
  panel.querySelectorAll("[data-receipt-type]").forEach((button) => {
    button.addEventListener("click", () => {
      const opening = collapse.getAttribute("aria-expanded") !== "true";
      const scrollContainer = panel.closest(".modal-body");
      const initialScroll = scrollContainer?.scrollTop;
      const startHeight = body.hidden ? 0 : body.getBoundingClientRect().height;
      const startOpacity = body.hidden ? 0 : getComputedStyle(body).opacity;
      bodyAnimation?.cancel();
      bodyAnimation = null;
      body.hidden = false;
      body.inert = false;
      collapse.hidden = false;
      collapse.setAttribute("aria-expanded", "true");
      panel.querySelector("[data-receipt-description]").textContent = button.querySelector(".project-document-type-description").textContent;
      // Keep each form mounted so switching types does not discard entered values.
      panel.querySelectorAll("[data-receipt-type]").forEach((item) => {
        item.setAttribute("aria-pressed", String(item === button));
        item.querySelector(".project-document-type-action").innerHTML = item === button ? "เลือกแล้ว <span>✓</span>" : "เลือกเอกสารนี้ <span>→</span>";
      });
      editor.querySelectorAll("form").forEach((form) => { form.hidden = true; });
      let form = editor.querySelector(`[data-document-type="${button.dataset.receiptType}"]`);
      if (!form) {
        form = document.createElement("form");
        form.dataset.documentType = button.dataset.receiptType;
        form.className = "project-document-form";
        editor.appendChild(form);
        mountReceiptForm(form, project, button.dataset.receiptType);
      }
      form.hidden = false;
      animateBody(startHeight, startOpacity, true).then(completed => {
        if (!completed || !opening || !scrollContainer || !body.isConnected || body.inert || body.hidden) return;
        // Bring the selector near the top so more of the form is visible,
        // while respecting any scroll the user made during expansion.
        if (Math.abs(scrollContainer.scrollTop - initialScroll) > 2) return;
        const room = button.getBoundingClientRect().top - scrollContainer.getBoundingClientRect().top - 16;
        if (room <= 0) return;
        scrollContainer.scrollBy({
          top: room,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
        });
      });
      button.focus({ preventScroll: true });
    });
  });
}

function mountReceiptForm(form, project, type) {
  const template = resolveProjectReceiptTemplate(project);
  const esc = receiptEscape, certificate = type === "certificate";
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
  const unit = receiptProjectUnit(project);
  let range, dateError = "";
  try { range = receiptDateRange(project); } catch (error) { dateError = error.message; }
  const defaultDate = range && today >= range.min && today <= range.max ? today : "";
  const field = (name, label, value = "", inputType = "text", required = true, max = 100) =>
    `<label class="project-document-field" data-field="${name}">${label}${required ? " *" : ""}<input class="login-input" name="${name}" type="${inputType}" value="${esc(value)}" ${required ? "required" : ""} ${name === "unit" ? "readonly" : ""} ${inputType === "date" && range ? `min="${range.min}" max="${range.max}"` : ""} maxlength="${max}"></label>`;
  form.innerHTML = `
    ${template.available ? "" : `<p data-template-note role="status" tabindex="-1">${esc(template.note)}</p>`}
    ${dateError ? `<p data-template-note role="status" tabindex="-1" class="project-document-error">${esc(dateError)}</p>` : `<p class="project-document-date-hint">วันที่ในเอกสาร: <strong>${receiptDate(range.min)} – ${receiptDate(range.max)}</strong> <span>(วันที่อนุมัติถึงวันปฏิบัติงานสุดท้าย)</span></p>`}
    <fieldset data-receipt-fields>
      <legend>${PROJECT_RECEIPT_TITLES[type]}</legend>
      <p>ช่องที่มี * จำเป็นต้องกรอก</p>
      <div class="project-document-grid">
        ${certificate ? field("unit", "หน่วยงาน โครงการ", unit, "text", true, 180) : ""}
        ${field("date", certificate ? "วันที่ลงนามรับรอง" : "วันที่รับเงิน", defaultDate, "date")}
        ${certificate ? field("position", "ตำแหน่งในหน่วยงาน / โครงการ") : field("place", "เขียนที่ (สถานที่ซื้อ)")}
        ${field("person", certificate ? "ชื่อ–นามสกุลผู้ซื้อ / จ้าง" : "ชื่อ–นามสกุลผู้รับเงิน")}
        ${certificate ? "" : field("house", "บ้านเลขที่") + field("road", "ถนน", "", "text", false) + field("subdistrict", "ตำบล / แขวง") + field("district", "อำเภอ / เขต") + field("province", "จังหวัด") + field("phone", "เบอร์โทรศัพท์ผู้รับเงิน", "", "tel", true, 30) + field("payer", "ชื่อ–นามสกุลผู้จ่ายเงิน")}
        ${template.key === "club" ? field("advisor", "ชื่อ–นามสกุลอาจารย์ที่ปรึกษา") : ""}
      </div>
      <h4>รายการค่าใช้จ่าย</h4>
      <p>${certificate ? "ระบุรายละเอียดและหมายเหตุว่าใช้ในงานใด" : "ระบุรายละเอียด จำนวน และราคาต่อหน่วยในช่องรายการ"} (สูงสุด ${certificate ? 14 : 8} รายการต่อใบ)</p>
      <div data-receipt-rows></div>
      <button type="button" class="btn-ghost" data-add-receipt-row>+ เพิ่มรายการ</button>
      <p class="project-document-total" data-receipt-total aria-live="polite">รวม 0.00 บาท</p>
      <p data-receipt-error role="alert" class="project-document-error"></p>
      <div class="modal-actions receipt-document-actions"><button type="button" class="btn-ghost" data-full-preview>ดูตัวอย่างเต็มจอ</button><button type="submit" class="btn-primary">พิมพ์ / บันทึก PDF</button></div>
    </fieldset>`;
  form.noValidate = true;
  const fields = form.querySelector('[data-receipt-fields]');
  const workspace = document.createElement('div');
  workspace.className = 'receipt-live-workspace';
  workspace.dataset.view = 'edit';
  fields.before(workspace);
  workspace.innerHTML = `<div class="receipt-live-switch" role="group" aria-label="มุมมองเอกสาร">
    <button type="button" class="receipt-view-option" data-live-view="edit" aria-pressed="true">กรอกข้อมูล</button>
    <button type="button" class="receipt-view-option" data-live-view="preview" aria-pressed="false">ตัวอย่างเอกสาร</button>
  </div><aside class="receipt-live-preview" aria-label="ตัวอย่าง${PROJECT_RECEIPT_TITLES[type]}">
    <strong>ตัวอย่างเอกสาร</strong><p>อัปเดตตามข้อมูลที่กรอก · ตรวจข้อมูลให้ครบก่อนพิมพ์</p>
    <p data-live-field role="status">เลือกช่องกรอกเพื่อดูตำแหน่งบนเอกสาร</p>
    <p data-live-status role="status"></p>
    <iframe title="ตัวอย่าง${PROJECT_RECEIPT_TITLES[type]}" sandbox="allow-scripts allow-same-origin"></iframe>
  </aside>`;
  workspace.insertBefore(fields, workspace.querySelector('aside'));
  const actions = form.querySelector('.receipt-document-actions');
  workspace.after(actions);
  const error = form.querySelector('[data-receipt-error]');
  actions.before(error);
  const frame = workspace.querySelector('iframe');
  let activeInput;
  function highlightPreview(scroll = false) {
    const doc = frame.contentDocument;
    if (!doc) return;
    doc.querySelectorAll('.receipt-active-field').forEach(node => node.classList.remove('receipt-active-field'));
    if (!activeInput?.isConnected || !form.contains(activeInput)) return;
    const row = activeInput.closest('.project-document-row');
    const index = row ? [...row.parentElement.children].indexOf(row) : -1;
    const targets = [...doc.querySelectorAll('[data-preview-field]')].filter(node =>
      node.dataset.previewField === activeInput.name && (index < 0 || node.dataset.previewRow === String(index)));
    targets.forEach(node => node.classList.add('receipt-active-field'));
    if (scroll && frame.clientWidth && targets[0]) {
      const box = targets[0].getBoundingClientRect();
      if (box.top < 12 || box.bottom > frame.clientHeight - 12) {
        frame.contentWindow.scrollBy({ top: box.top - frame.clientHeight / 3, behavior: 'instant' });
      }
    }
  }
  form.addEventListener('focusin', event => {
    if (!event.target.matches('input[name]')) return;
    activeInput = event.target;
    const label = activeInput.closest('label')?.childNodes[0]?.textContent.trim().replace(/\s*\*$/, '') || activeInput.name;
    const row = activeInput.closest('.project-document-row');
    workspace.querySelector('[data-live-field]').textContent = `กำลังกรอก: ${label}${row ? ' · ' + row.querySelector('legend').textContent : ''}`;
    highlightPreview(true);
  });
  function buildLivePreview() {
    const data = Object.fromEntries(new FormData(form));
    let invalidAmount = false;
    const items = [...rows.children].map(row => {
      const value = row.querySelector('[name="amount"]').value;
      let satang = null;
      if (value) {
        try { satang = receiptSatang(value); } catch { invalidAmount = true; }
      } else if (row.querySelector('[name="amount"]').validity.badInput) invalidAmount = true;
      return {
        description: row.querySelector('[name="description"]').value.trim(), satang,
        date: certificate ? row.querySelector('[name="itemDate"]').value : '',
        note: certificate ? row.querySelector('[name="note"]').value.trim() : ''
      };
    });
    const html = buildReceiptDocument(type, data, items, project, document.baseURI, { draft: true });
    const previewDocument = new DOMParser().parseFromString(html, 'text/html');
    applyThaiSegmentation(previewDocument.querySelector('.receipt-sheet'), 'p, .signature, td:not(.money), .fill');
    return { html: '<!doctype html>' + previewDocument.documentElement.outerHTML, sheet: previewDocument.querySelector('.receipt-sheet').outerHTML, invalidAmount };
  }
  form.querySelector('[data-full-preview]').addEventListener('click', () => {
    error.textContent = '';
    try {
      const { html, invalidAmount } = buildLivePreview();
      const dialog = document.createElement('dialog');
      dialog.className = 'receipt-full-preview';
      dialog.setAttribute('aria-label', 'ตัวอย่างเอกสารเต็มจอ');
      dialog.innerHTML = `<header><strong>ตัวอย่าง${PROJECT_RECEIPT_TITLES[type]}</strong><button type="button" class="modal-close" aria-label="ปิดตัวอย่างเอกสารและกลับไปแก้ไข" autofocus>✕</button></header>
        <p>${invalidAmount ? 'จำนวนเงินที่ไม่ถูกต้องยังไม่รวมในยอดตัวอย่าง' : 'ตัวอย่างจากข้อมูลที่กรอก · ตรวจข้อมูลให้ครบก่อนพิมพ์'}</p>
        <iframe title="ตัวอย่างเอกสารเต็มจอ" sandbox="allow-scripts allow-same-origin"></iframe>`;
      document.body.appendChild(dialog);
      dialog.querySelector('button').onclick = () => dialog.close();
      dialog.addEventListener('close', () => { dialog.remove(); form.querySelector('[data-full-preview]').focus(); }, { once: true });
      dialog.showModal();
      dialog.querySelector('iframe').srcdoc = html;
    } catch (reason) { error.textContent = reason.message || 'แสดงตัวอย่างไม่ได้ กรุณาลองอีกครั้ง'; }
  });
  let previewTimer;
  let previewInitialized = false;
  frame.addEventListener('receiptpreviewready', updatePreview);
  function updatePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      if (!form.isConnected || !frame.clientWidth || !template.available || !range) return;
      const status = workspace.querySelector('[data-live-status]');
      try {
        const { html, sheet, invalidAmount } = buildLivePreview();
        if (!previewInitialized) {
          previewInitialized = true;
          frame.srcdoc = html;
        } else if (frame.contentWindow?.updateReceiptPreview) {
          frame.contentWindow.updateReceiptPreview(sheet);
        }
        highlightPreview();
        // If fonts are still loading, the ready event renders the latest input.
        status.textContent = invalidAmount ? 'จำนวนเงินที่ไม่ถูกต้องยังไม่รวมในยอดตัวอย่าง' : '';
      } catch {
        status.textContent = 'แสดงตัวอย่างไม่ได้ กรุณาตรวจข้อมูลแล้วลองแก้ไขอีกครั้ง';
        // Keep the last valid preview visible while the user corrects input.
      }
    }, 100);
  }
  workspace.querySelectorAll('[data-live-view]').forEach(button => {
    button.addEventListener('click', () => {
      workspace.dataset.view = button.dataset.liveView;
      workspace.querySelectorAll('[data-live-view]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    });
  });
  // Hidden preview panes have no layout dimensions. Render when revealed so
  // the shared pagination measures the paper at its actual print size.
  let previewVisible = false;
  const previewObserver = new ResizeObserver(() => {
    const visible = frame.clientWidth > 0;
    if (visible && !previewVisible) { updatePreview(); highlightPreview(true); }
    previewVisible = visible;
  });
  previewObserver.observe(frame);
  form.addEventListener('input', updatePreview);
  form.addEventListener('change', updatePreview);
  const rows = form.querySelector("[data-receipt-rows]");
  const add = form.querySelector("[data-add-receipt-row]");
  function refresh() {
    updatePreview();
    [...rows.children].forEach((row, index) => {
      row.querySelector("legend").textContent = `รายการที่ ${index + 1}`;
      row.querySelector("[data-remove-row]").disabled = rows.children.length === 1;
    });
    add.disabled = rows.children.length >= (certificate ? 14 : 8);
    try {
      const total = [...rows.querySelectorAll('[name="amount"]')].reduce((sum, input) => sum + (input.value ? receiptSatang(input.value) : 0), 0);
      form.querySelector("[data-receipt-total]").textContent = `รวม ${receiptMoney(total)} บาท (${receiptBahtText(total)})`;
    } catch {
      form.querySelector("[data-receipt-total]").textContent = "กรุณาตรวจสอบจำนวนเงินในแต่ละรายการ";
    }
  }
  function addRow() {
    if (rows.children.length >= (certificate ? 14 : 8)) return;
    const row = document.createElement("fieldset");
    row.className = "project-document-row";
    row.innerHTML = `<legend></legend><div class="project-document-grid">
      ${certificate ? field("itemDate", "วันที่ซื้อ / จ้าง", form.elements.date.value || defaultDate, "date") : ""}
      ${certificate ? "" : field("description", "รายละเอียดรายการ", "", "text", true, 160)}
      <label class="project-document-field" data-field="amount">จำนวนเงิน (บาท) *<input class="login-input" name="amount" type="number" min="0.01" max="999999999.99" step="0.01" inputmode="decimal" required></label>
      ${certificate ? field("description", "รายละเอียดรายการ", "", "text", true, 100) : ""}
      ${certificate ? field("note", "หมายเหตุ / ใช้ในงานใด", "", "text", false, 80) : ""}
      </div><button type="button" class="btn-ghost" data-remove-row>ลบรายการ</button>`;
    row.querySelector("[data-remove-row]").onclick = () => { row.remove(); refresh(); add.focus(); };
    rows.appendChild(row);
    refresh();
  }
  add.onclick = () => { addRow(); rows.lastElementChild.querySelector("input")?.focus(); };
  rows.addEventListener("input", refresh);
  addRow();
  form.querySelector("[data-receipt-fields]").disabled = !template.available || !range;
  actions.querySelectorAll('button').forEach(button => { button.disabled = !template.available || !range; });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    if (button.disabled) return;
    const error = form.querySelector("[data-receipt-error]");
    error.textContent = "";
    if (!resolveProjectReceiptTemplate(project).available) return;
    if (!form.checkValidity()) {
      workspace.querySelector('[data-live-view="edit"]').click();
      form.reportValidity();
      return;
    }
    let preview;
    const buttonLabel = button.textContent;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.textContent = "กำลังเตรียมเอกสาร…";
    try {
      const data = Object.fromEntries(new FormData(form));
      for (const input of form.querySelectorAll("input[required]")) {
        if (!input.value.trim()) { workspace.querySelector('[data-live-view="edit"]').click(); input.focus(); throw new Error("กรุณากรอกข้อมูลให้ครบถ้วน"); }
      }
      const items = [...rows.children].map((row) => ({
        description: row.querySelector('[name="description"]').value.trim(),
        satang: receiptSatang(row.querySelector('[name="amount"]').value),
        date: certificate ? row.querySelector('[name="itemDate"]').value : "",
        note: certificate ? row.querySelector('[name="note"]').value.trim() : ""
      }));
      const html = buildReceiptDocument(type, data, items, project, document.baseURI, { requestPrint: true });
      const printDocument = new DOMParser().parseFromString(html, "text/html");
      applyThaiSegmentation(printDocument.querySelector(".receipt-sheet"), "p, .signature, td:not(.money), .fill");
      preview = window.open("", "_blank");
      if (!preview) throw new Error("ไม่สามารถเปิดตัวอย่างได้ กรุณาอนุญาตหน้าต่างป๊อปอัปแล้วลองอีกครั้ง");
      showProjectDocumentLoading(preview);
      // Let the loading view paint before replacing it with the document.
      await new Promise(resolve => window.setTimeout(resolve, 180));
      if (preview.closed) throw new Error("หน้าตัวอย่างถูกปิด กรุณาเปิดตัวอย่างอีกครั้ง");
      preview.document.open();
      preview.document.write("<!doctype html>" + printDocument.documentElement.outerHTML);
      preview.document.close();
    } catch (reason) {
      if (preview) preview.close();
      error.textContent = reason.message || "สร้างเอกสารไม่สำเร็จ กรุณาลองอีกครั้ง";
    } finally {
      button.disabled = false;
      button.removeAttribute("aria-busy");
      button.textContent = buttonLabel;
    }
  });
}

function buildReceiptDocument(type, data, items, project, baseURI, { draft = false, requestPrint = false } = {}) {
  if (!Object.hasOwn(PROJECT_RECEIPT_TITLES, type)) throw new Error("ประเภทเอกสารไม่ถูกต้อง");
  const esc = receiptEscape, certificate = type === "certificate";
  const club = resolveProjectReceiptTemplate(project).key === "club";
  if (!draft && club && !String(data.advisor || "").trim()) throw new Error("กรุณากรอกชื่ออาจารย์ที่ปรึกษา");
  const range = receiptDateRange(project);
  if (!draft) validateReceiptDate(data.date, range);
  if (certificate) {
    if (!draft) items.forEach((item) => validateReceiptDate(item.date, range));
    data = { ...data, unit: receiptProjectUnit(project) };
    if (!draft && !data.unit) throw new Error("โครงการยังไม่มีข้อมูลหน่วยงาน โครงการ กรุณาติดต่อผู้ดูแลโครงการ");
  }
  const maxRows = certificate ? 14 : 8;
  if (!items.length || items.length > maxRows) throw new Error("จำนวนรายการเกินแบบฟอร์ม");
  const total = items.reduce((sum, item) => {
    if (draft && item.satang === null) return sum;
    if (!Number.isSafeInteger(item.satang) || item.satang <= 0) throw new Error("จำนวนเงินไม่ถูกต้อง");
    return sum + item.satang;
  }, 0);
  if (!draft) receiptDate(data.date, true);
  const displayDate = value => {
    if (draft && !value) return '';
    return receiptDate(value);
  };
  const line = (text, key = "") => `<span class="fill"${key ? ` data-preview-field="${key}"` : ""}>${esc(text || "") || "&nbsp;"}</span>`;
  const field = (label, value, key = "") => `<span class="receipt-field-label">${label}</span>${line(value, key)}`;
  const [year, , day] = (data.date || "").split("-").map(Number);
  const monthName = !data.date && draft ? "" : new Intl.DateTimeFormat("th-TH", { month: "long", timeZone: "Asia/Bangkok" }).format(new Date(data.date + "T12:00:00+07:00"));
  const sign = (name, role, key) => `<div class="signature"><div class="signature-line" aria-label="ช่องลงนาม"></div><div class="signature-name"><span>(</span>${line(name, key)}<span>)</span></div><div>${role}</div></div>`;
  const tableRows = Array.from({ length: maxRows }, (_, i) => {
    const item = items[i];
    return certificate
      ? `<tr${item ? ` data-receipt-amount="${item.satang ?? 0}"` : ""}><td data-preview-field="itemDate" data-preview-row="${i}">${item ? esc(displayDate(item.date)) : "&nbsp;"}</td><td class="receipt-description" data-preview-field="description" data-preview-row="${i}">${item ? esc(item.description) : ""}</td><td class="money" data-preview-field="amount" data-preview-row="${i}">${item && item.satang !== null ? receiptMoney(item.satang) : ""}</td><td class="receipt-description" data-preview-field="note" data-preview-row="${i}">${item ? esc(item.note) : ""}</td></tr>`
      : `<tr${item ? ` data-receipt-amount="${item.satang ?? 0}"` : ""}><td class="receipt-description" data-preview-field="description" data-preview-row="${i}">${item ? esc(item.description) : "&nbsp;"}</td><td class="money" data-preview-field="amount" data-preview-row="${i}">${item && item.satang !== null ? receiptMoney(item.satang) : ""}</td></tr>`;
  }).join("");
  const cssURL = esc(new URL("css/pages/receipt-print.css", baseURI).href);
  return `<!doctype html><html lang="th" data-theme="${typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? "dark" : "light"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${esc(project.code || "โครงการ")}_${PROJECT_RECEIPT_TITLES[type]}</title>${draft ? "" : '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Kanit:wght@300;400;500;600;700&amp;display=swap">'}<link rel="stylesheet" href="${cssURL}"></head>
    ${draft ? '<style>.receipt-toolbar, .receipt-print-dialog { display: none !important; } .receipt-preview-stage { width: 794px; padding: 0; margin: auto; background: transparent; } .receipt-sheet { margin: 8px auto; } body { background: #eef0f3; } .receipt-active-field { position: relative; } .receipt-active-field::after { content: ""; position: absolute; inset: -.6mm 0 .6mm; background: rgba(236, 72, 153, .10); border: 1.5px solid #ec4899; border-radius: 2px; pointer-events: none; } @media print { .receipt-active-field::after { display: none; } }</style>' : ''}
    <body><nav class="receipt-toolbar" aria-label="เครื่องมือเอกสาร"><div class="receipt-toolbar-inner">
      <div class="receipt-project-info"><div class="receipt-project-meta"><span class="receipt-project-code">${esc(project.code || "โครงการ")}</span><span>ตัวอย่าง${PROJECT_RECEIPT_TITLES[type]}</span></div><div class="receipt-project-name">${esc(project.name || "")}</div></div>
      <div class="receipt-toolbar-actions"><button class="receipt-ui-button receipt-ui-secondary" type="button" onclick="window.close()"><span aria-hidden="true">←</span> กลับไปแก้ไข</button><button class="receipt-ui-button receipt-ui-primary" type="button" id="receiptPrint" disabled>กำลังเตรียมเอกสาร…</button></div>
      <span id="receiptPrintStatus" role="status"></span>
    </div></nav>
    <dialog id="receiptPrintDialog" class="receipt-print-dialog" aria-labelledby="receiptPrintDialogTitle">
      <div class="receipt-dialog-heading"><span class="receipt-dialog-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7z"/><path d="M16 11h1"/></svg></span><div><h2 id="receiptPrintDialogTitle">ตรวจสอบก่อนพิมพ์</h2><p>เตรียมเอกสารให้ครบก่อนนำส่ง</p></div><button type="button" id="receiptPrintClose" class="receipt-dialog-close" aria-label="ปิดหน้าต่างตรวจสอบก่อนพิมพ์">×</button></div>
      ${receiptSubmissionNotice(type)}
      <div class="receipt-print-dialog-actions">
        <button class="receipt-ui-button receipt-ui-secondary" type="button" id="receiptPrintCancel" autofocus>กลับไปตรวจสอบ</button>
        <button class="receipt-ui-button receipt-ui-primary" type="button" id="receiptPrintConfirm">รับทราบและพิมพ์</button>
      </div>
    </dialog>
    <div class="receipt-preview-stage"><main class="receipt-sheet ${certificate ? "certificate" : "voucher"}${club ? " club" : ""}"><h1>${PROJECT_RECEIPT_TITLES[type]}</h1>
    ${certificate ? `<p class="unit receipt-field-row">${field("หน่วยงาน", data.unit, "unit")}</p>` : `<div class="place"><p class="receipt-field-row">${field("เขียนที่", data.place, "place")}</p><p class="receipt-field-row receipt-date-row">${field("วันที่", day, "date")}${field("เดือน", monthName, "date")}${field("พ.ศ.", year ? year + 543 : "", "date")}</p></div>
      <div class="recipient"><p class="receipt-field-row receipt-person-row">${field("ข้าพเจ้า", data.person, "person")}${field("บ้านเลขที่", data.house, "house")}${field("ถนน", data.road, "road")}</p>
      <p class="receipt-field-row receipt-address-row">${field("ตำบล/แขวง", data.subdistrict, "subdistrict")}${field("อำเภอ/เขต", data.district, "district")}${field("จังหวัด", data.province, "province")}</p>
      <p class="receipt-field-row">${field("เบอร์โทรศัพท์", data.phone, "phone")}</p><p>ได้รับเงินจากสโมสรนิสิต จุฬาลงกรณ์มหาวิทยาลัย ดังรายการต่อไปนี้</p></div>`}
    <table><colgroup>${certificate ? '<col style="width:17%"><col style="width:40%"><col style="width:20%"><col style="width:23%">' : '<col style="width:72%"><col style="width:28%">'}</colgroup>
    <thead><tr>${certificate ? "<th>วันที่</th><th>รายละเอียด</th><th>จำนวนเงิน</th><th>หมายเหตุ</th>" : "<th>รายการ</th><th>จำนวนเงิน</th>"}</tr></thead>
    <tbody>${tableRows}<tr data-receipt-total-row>${certificate ? '<td></td><td class="money" data-page-total-label>รวม</td>' : '<td class="money" data-page-total-label>รวม</td>'}<td class="money" data-page-total>${receiptMoney(total)}</td>${certificate ? "<td></td>" : ""}</tr></tbody></table>
    <div class="receipt-ending"><p class="total-words receipt-field-row">${field("รวมเงิน (ตัวอักษร)", receiptBahtText(total))}</p>
    ${certificate ? `<div class="declaration"><p class="receipt-field-row receipt-certifier-row">${field("ข้าพเจ้า", data.person, "person")}${field("ตำแหน่ง", data.position, "position")}</p><p class="receipt-field-row">${field("หน่วยงาน", data.unit, "unit")}</p><p>ขอรับรองว่ารายจ่ายข้างต้นนี้ ไม่อาจเรียกใบเสร็จรับเงินจากผู้รับเงินได้และข้าพเจ้าได้จ่ายเงินในการดำเนินการอย่างโดยแท้จริง</p></div><div class="certificate-sign">${sign(data.person, `<span data-preview-field="date">วันที่ ${esc(displayDate(data.date))}</span>`, "person")}${club ? sign(data.advisor, "อาจารย์ที่ปรึกษา", "advisor") : ""}</div>` : sign(data.person, "ผู้รับเงิน", "person") + sign(data.payer, "ผู้จ่ายเงิน", "payer") + (club ? sign(data.advisor, "อาจารย์ที่ปรึกษา", "advisor") : "")}</div></main></div>
    <script src="${esc(new URL('js/features/project/receipt-pagination.js', baseURI).href)}"></script>
    <script>
    ${receiptBahtText.toString()}
    function layoutReceiptFields() {
      document.querySelectorAll('.unit').forEach(unit => {
        unit.classList.remove('unit-wide');
        if (unit.querySelector('.fill').getBoundingClientRect().height > parseFloat(getComputedStyle(unit).lineHeight) * 1.5) unit.classList.add('unit-wide');
      });
      document.querySelectorAll('.fill').forEach(field => {
        field.querySelector('.fill-rules')?.remove();
        const height = parseFloat(getComputedStyle(field).lineHeight);
        const count = Math.max(1, Math.round(field.clientHeight / height));
        const rules = document.createElement('span');
        rules.className = 'fill-rules pdf-no-segment';
        rules.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < count; i++) {
          const rule = document.createElement('span');
          rule.className = 'fill-rule';
          rule.style.height = height + 'px';
          rules.appendChild(rule);
        }
        field.appendChild(rules);
      });
    }
    window.addEventListener('load', async () => {
      const button = document.getElementById('receiptPrint');
      try {
        const fonts = await Promise.all([document.fonts.load('16pt ReceiptThai'), document.fonts.load('bold 16pt ReceiptThai')]);
        if (fonts.some(result => !result.length)) throw new Error('font');
        // Resolve long unit headers before measuring the available table area.
        layoutReceiptFields();
        document.querySelectorAll('.fill-rules').forEach(rule => rule.remove());
        paginateReceiptDocument();
        layoutReceiptFields();
        if (${draft}) {
          const fit = () => {
            const stage = document.querySelector('.receipt-preview-stage');
            stage.style.zoom = Math.min(1, (window.innerWidth - 16) / 794);
          };
          // Replace and lay out the paper synchronously in the existing document.
          // Keep CSS, loaded fonts and the scroll position across input changes.
          window.updateReceiptPreview = (sheet) => {
            const stage = document.querySelector('.receipt-preview-stage');
            const previous = stage.innerHTML;
            const zoom = stage.style.zoom;
            const scrollX = window.scrollX, scrollY = window.scrollY;
            try {
              stage.style.zoom = '1';
              stage.innerHTML = sheet;
              layoutReceiptFields();
              stage.querySelectorAll('.fill-rules').forEach(rule => rule.remove());
              paginateReceiptDocument();
              layoutReceiptFields();
            } catch (error) {
              stage.innerHTML = previous;
              throw error;
            } finally {
              stage.style.zoom = zoom;
              fit();
              window.scrollTo(scrollX, scrollY);
            }
          };
          fit();
          window.addEventListener('resize', fit);
          window.frameElement?.dispatchEvent(new Event('receiptpreviewready'));
          return;
        }
        const dialog = document.getElementById('receiptPrintDialog');
        document.getElementById('receiptPrintCancel').onclick = () => dialog.close();
        document.getElementById('receiptPrintClose').onclick = () => dialog.close();
        document.getElementById('receiptPrintConfirm').onclick = () => {
          dialog.close();
          window.print();
        };
        button.disabled = false;
        button.textContent = 'พิมพ์ / บันทึก PDF';
        button.onclick = () => dialog.showModal();
        if (${requestPrint}) dialog.showModal();
      } catch (error) { if (${draft}) { const status = document.getElementById('receiptPrintStatus'); document.body.prepend(status); status.style.cssText = 'display:block;font:14px sans-serif;padding:12px;color:#b91c1c'; } document.getElementById('receiptPrintStatus').textContent = error.message === 'font' ? 'โหลดฟอนต์ไม่สำเร็จ กรุณาปิดแล้วเปิดตัวอย่างอีกครั้ง' : 'เตรียมเอกสารไม่สำเร็จ: ' + error.message; }
    });</script></body></html>`;
}
