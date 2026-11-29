/* ===== PDF Auto-fill ===== */
const PDF_SIGNERS = {
  treasurerName: "นายธุวานนท์ กิ้มเฉี้ยง",
  treasurerPhone: "094-969-6495",
  presidentName: "นางสาวเกวลี เอกโยคยะ",
  viceRectorName: "รองศาสตราจารย์ ดร.สุกัญญา สมไพบูลย์"
};

function getPdfSigners(project) {
  const year = getPdfDocumentYear(project);
  const configured = globalThis.SGCU_APP_CONFIG?.documents?.signersByAcademicYear?.[year] || {};
  return {
    treasurerName: (configured.treasurerName || PDF_SIGNERS.treasurerName).toString().trim(),
    treasurerPhone: (configured.treasurerPhone || PDF_SIGNERS.treasurerPhone).toString().trim(),
    presidentName: (configured.presidentName || PDF_SIGNERS.presidentName).toString().trim(),
    viceRectorName: (configured.viceRectorName || PDF_SIGNERS.viceRectorName).toString().trim(),
    approvalMeetingBody: (configured.approvalMeetingBody || "สภานิสิต").toString().trim()
  };
}

let orgAccountMap = null;

function ensureOrgAccountMap() {
  if (orgAccountMap) return Promise.resolve();
  return Promise.resolve()
    .then(async () => {
      if ((!Array.isArray(orgFilters) || !orgFilters.length) && typeof loadOrgFilters === "function") {
        await loadOrgFilters();
      }
      const map = {};
      const rows = typeof getProjectOrgFiltersForYear === "function"
        ? getProjectOrgFiltersForYear()
        : (Array.isArray(orgFilters) ? orgFilters : []);
      rows.forEach((item) => {
        const name = (item?.name || "").toString().trim();
        const acc = (item?.accountNo || item?.bankAccount || "").toString().trim();
        if (name) map[name] = acc;
      });
      orgAccountMap = map;
    })
    .catch(() => {
      orgAccountMap = {};
    });
}

function formatPdfNumber(value) {
  if (value === null || value === undefined || value === "" || isNaN(value)) return "";
  return formatMoney(value);
}

function splitPdfAmount(value) {
  const amount = parseAmountNumber(value);
  if (amount === null) return { baht: "", satang: "" };
  const [baht, satang] = amount.toFixed(2).split(".");
  return { baht: Number(baht).toLocaleString("en-US"), satang };
}

function formatPercentForPdf(value) {
  if (value === null || value === undefined || value === "" || isNaN(value)) return "";
  return Number(value).toFixed(0);
}

function buildPdfTitle(project) {
  const projectCode = (project?.code || "").toString().trim();
  const base = `${projectCode || "โครงการ"}_เอกสารยืมรองจ่าย`;
  return base.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
}

function getPdfDocumentYear(project) {
  const candidates = [project?.year, project?.approveDate, project?.lastWorkDate];
  for (const candidate of candidates) {
    const text = (candidate ?? "").toString().trim();
    if (!text) continue;
    const years = text.match(/\d{4}/g);
    if (!years?.length) continue;
    const year = Number(years[years.length - 1]);
    if (!Number.isFinite(year)) continue;
    return String(year < 2400 ? year + 543 : year);
  }
  return String(new Date().getFullYear() + 543);
}

function escapeHtml(text) {
  return text.replace(/[&<>\"]/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "\"":
        return "&quot;";
      default:
        return ch;
    }
  });
}

function getAdvanceLoanAmounts(project) {
  const isTransferEffective = (project.transferStatus || "").trim() ===
    "กระบวนการโอนงบประมาณมีผลบังคับใช้";
  const budget100 = isTransferEffective
    ? project.transferNet
    : (project.approvedBudget100 != null ? project.approvedBudget100 : project.budget || 0);
  const advancePercent = Number.isFinite(Number(project.advancePercent))
    ? Number(project.advancePercent)
    : 80;
  const configuredAdvanceAmount = parseAmountNumber(project.advanceAmount);
  const advanceAmount = !isTransferEffective && configuredAdvanceAmount != null
    ? configuredAdvanceAmount
    : Math.round(Number(budget100 || 0) * (advancePercent / 100) * 100) / 100;
  return { isTransferEffective, budget100, advancePercent, advanceAmount };
}

function buildPdfData(project, signatureData) {
  const { budget100, advancePercent, advanceAmount } = getAdvanceLoanAmounts(project);
  const budgetParts = splitPdfAmount(budget100);
  const advanceParts = splitPdfAmount(advanceAmount);
  const dateRange = formatThaiDateRange(project.approveDate, project.lastWorkDate);
  const evidenceDueDateText = formatThaiDateNoPrefix(project.evidenceDueDate);
  const signers = getPdfSigners(project);

  const orgAccountNo = (orgAccountMap && project.orgName && orgAccountMap[project.orgName])
    ? orgAccountMap[project.orgName]
    : "407-313892-5";

  const orgAccountName = (project.orgGroup === "องค์การบริหารสโมสรนิสิต")
    ? "องค์การบริหารสโมสรนิสิต"
    : (project.orgName || "");

  let pdfOrgGroup = project.orgGroup || "";
  if (pdfOrgGroup === "องค์การบริหารสโมสรนิสิต, สภานิสิต") {
    pdfOrgGroup = "สโมสรนิสิต";
  }

  return {
    projectName: project.name || "",
    projectCode: project.code || "",
    orgName: project.orgName || "",
    orgGroup: pdfOrgGroup,
    councilSessionText: project.councilSessionText || "",
    approvalMeetingBody: signers.approvalMeetingBody,
    projectDateRange: dateRange,
    approvedBudget100Text: formatPdfNumber(budget100),
    approvedBudget80Text: formatPdfNumber(advanceAmount),
    approvedBudget100Baht: budgetParts.baht,
    approvedBudget100Satang: budgetParts.satang,
    approvedBudget80Baht: advanceParts.baht,
    approvedBudget80Satang: advanceParts.satang,
    approvedBudget100Words: thaiBahtText(budget100),
    approvedBudget80Words: thaiBahtText(advanceAmount),
    evidenceDueDateText,
    advancePercentText: formatPercentForPdf(advancePercent),
    documentYear: getPdfDocumentYear(project),
    transferDocNo: project.transferDocNo || "",
    signerTreasurerName: signers.treasurerName,
    signerTreasurerPhone: signers.treasurerPhone,
    signerPresidentName: signers.presidentName,
    viceRectorName: signers.viceRectorName,
    projectLeadName: signatureData.name,
    projectLeadPhone: signatureData.phone,
    orgAccountNo: orgAccountNo,
    orgAccountName: orgAccountName,
    orgHeadName: signatureData.headName,
    clubTreasurerName: signatureData.clubTreasurer,
    advisorName: signatureData.advisor
  };
}

function fillPdfFields(data, rootEl = pdfRootEl) {
  if (!rootEl) return;
  rootEl.querySelectorAll("[data-pdf-field]").forEach((el) => {
    const key = el.getAttribute("data-pdf-field");
    const value = data[key];
    const text = value == null ? "" : value.toString().trim();
    el.textContent = text;
  });
}

function applyThaiSegmentation(rootEl, selector = ".pdf-paragraph, .pdf-sign-name, .pdf-sign-role, .pdf-sign-org, [data-pdf-field]") {
  if (!rootEl || typeof Intl === "undefined" || !Intl.Segmenter) return;

  const segmenter = new Intl.Segmenter("th", { granularity: "word" });
  const doc = rootEl.ownerDocument;
  const walker = doc.createTreeWalker(rootEl, 4);
  const textNodes = [];

  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (!parent || parent.closest("style, script, .pdf-no-segment")) continue;
    if (!parent.closest(selector)) continue;
    textNodes.push(node);
  }

  textNodes.forEach((node) => {
    const text = node.nodeValue || "";
    if (!text.trim() || !/[\u0E00-\u0E7F]/.test(text)) return;

    const frag = doc.createDocumentFragment();
    const segments = Array.from(segmenter.segment(text));
    segments.forEach((seg, index) => {
      frag.appendChild(doc.createTextNode(seg.segment));
      const next = segments[index + 1];
      const mayBreak =
        seg.isWordLike &&
        next?.isWordLike &&
        !/\s$/.test(seg.segment) &&
        !/^\s/.test(next.segment);
      if (!mayBreak) return;
      const breakEl = doc.createElement("wbr");
      breakEl.className = "pdf-thai-break";
      frag.appendChild(breakEl);
    });
    node.parentNode.replaceChild(frag, node);
  });
}

function setupPdfSignatures(rootEl, project) {
  const isCentral = ["องค์การบริหารสโมสรนิสิต", "สภานิสิต", "องค์การบริหารสโมสรนิสิต, สภานิสิต"].includes(project.orgGroup);
  const centralBlock = rootEl.querySelector("#sig-central");
  const clubBlock = rootEl.querySelector("#sig-club");
  
  if (centralBlock && clubBlock) {
    if (isCentral) {
      centralBlock.style.display = "block";
      clubBlock.style.display = "none";
    } else {
      centralBlock.style.display = "none";
      clubBlock.style.display = "block";
    }
  }

  if (isCentral) {
    rootEl.querySelectorAll('[data-pdf-field="orgName"]').forEach((el) => {
      el.style.display = "none";
    });
  }
}

function fitAdvanceLoanSignatures(rootEl) {
  const letter = rootEl.querySelector('.pdf-flow');
  const signaturePage = rootEl.querySelector('.pdf-signature-page');
  if (!letter || !signaturePage) return;
  const doc = rootEl.ownerDocument;
  const central = signaturePage.querySelector('#sig-central');
  const club = signaturePage.querySelector('#sig-club');
  const isCentral = central && central.style.display !== 'none';
  const columns = isCentral ? [central] : Array.from(club?.firstElementChild?.children || []);
  if (!columns.length) return;

  // Measure at the full A4 width, after assets load and before preview scaling.
  // Use the same 1mm rounding allowance as the printed page boxes.
  const pageBottom = letter.getBoundingClientRect().top + 296 * 96 / 25.4
    - parseFloat(doc.defaultView.getComputedStyle(letter).paddingBottom);
  while (columns.some(column => column.children.length)) {
    const row = doc.createElement('div');
    row.className = isCentral
      ? 'pdf-signature-block pdf-signature-inline'
      : 'pdf-signature-inline pdf-signature-inline-club';
    const originals = columns.map(column => column.firstElementChild);
    originals.forEach(block => row.appendChild(block ? block.cloneNode(true) : doc.createElement('div')));
    letter.appendChild(row);
    if (row.getBoundingClientRect().bottom > pageBottom) {
      row.remove();
      break;
    }
    originals.forEach(block => block?.remove());
  }
  if (columns.every(column => !column.children.length)) signaturePage.remove();
}

async function downloadProjectPdf(project, signatureData, printWin = null, options = {}) {
  if (!pdfRootEl) throw new Error("ไม่พบแบบฟอร์มเอกสาร กรุณารีเฟรชแล้วลองอีกครั้ง");

  // Account data improves the generated document, but a slow Firestore request
  // must never leave the Create PDF button waiting indefinitely.
  await Promise.race([
    ensureOrgAccountMap(),
    new Promise((resolve) => window.setTimeout(resolve, 2500))
  ]);

  if (printWin) {
    if (printWin.closed) throw new Error("หน้าตัวอย่างถูกปิด กรุณาเปิดตัวอย่างอีกครั้ง");
    if (!openPdfPrintWindow(project, printWin, signatureData, options)) throw new Error("ไม่สามารถเปิดตัวอย่างเอกสารได้");
    return;
  }

  if (!downloadPdfInSameTab(project, signatureData)) {
    throw new Error("PDF print view is unavailable");
  }
}

function showProjectDocumentLoading(printWin) {
printWin.document.write(`<!doctype html><html lang="th" data-theme="${document.documentElement.dataset.theme === "dark" ? "dark" : "light"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>กำลังเตรียมเอกสาร</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #fffafd; color: #475569; font: 16px/1.6 system-ui, sans-serif; }
    html[data-theme="dark"] body { background: #181818; color: #b8b8b8; }
    html[data-theme="dark"] .spinner { border-color: #404040; border-top-color: #f9a8d4; }
    [role="status"] { padding: 24px; text-align: center; }
    .spinner { display: block; width: 32px; height: 32px; margin: 0 auto 16px; border: 3px solid #fce7f3; border-top-color: #db2777; border-radius: 50%; animation: spin 800ms linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
  </style></head><body><div role="status"><span class="spinner" aria-hidden="true"></span>กำลังเตรียมเอกสาร…</div></body></html>`);
printWin.document.close();
}

function mountAdvanceLoanForm(panel, project) {
  const isCentral = ["องค์การบริหารสโมสรนิสิต", "สภานิสิต", "องค์การบริหารสโมสรนิสิต, สภานิสิต"].includes(project.orgGroup);
  const field = (name, label, type = "text") => `<label class="project-document-field" data-field="${name}">${escapeHtml(label)} *<input class="login-input" name="${name}" type="${type}" maxlength="150" required></label>`;
  panel.innerHTML = `<h3>สร้างเอกสารยืมรองจ่าย</h3>
    <p class="project-document-download-hint">แนะนำให้ดาวน์โหลดเอกสารผ่านคอมพิวเตอร์ (PC/Desktop)</p>
    <p class="project-document-context">กรอกข้อมูลผู้ลงนามเพื่อตรวจสอบเอกสารก่อนพิมพ์</p>
    <form class="project-document-form" novalidate>
      <div class="receipt-live-workspace" data-view="edit">
        <div class="receipt-live-switch" role="group" aria-label="มุมมองเอกสาร">
          <button type="button" class="receipt-view-option" data-live-view="edit" aria-pressed="true">กรอกข้อมูล</button>
          <button type="button" class="receipt-view-option" data-live-view="preview" aria-pressed="false">ตัวอย่างเอกสาร</button>
        </div>
        <fieldset data-receipt-fields><legend>ข้อมูลผู้ลงนาม</legend>
      <div class="project-document-grid">
        ${field("name", "ชื่อประธานโครงการ")}
        ${field("phone", "เบอร์โทรศัพท์ประธานโครงการ", "tel")}
        ${isCentral ? "" : field("headName", `ชื่อประธาน${project.orgName || "ชมรม"}`) + field("clubTreasurer", `ชื่อเหรัญญิก${project.orgName || "ชมรม"}`) + field("advisor", "ชื่ออาจารย์ที่ปรึกษา")}
      </div>
      </fieldset>
      <aside class="receipt-live-preview" aria-label="ตัวอย่างเอกสารยืมรองจ่าย">
        <strong>ตัวอย่างเอกสาร</strong><p>อัปเดตตามข้อมูลที่กรอก · ตรวจข้อมูลให้ครบก่อนพิมพ์</p>
        <p data-live-field role="status">เลือกช่องกรอกเพื่อดูตำแหน่งบนเอกสาร</p>
        <p data-live-status role="status"></p>
        <iframe title="ตัวอย่างเอกสารยืมรองจ่าย" sandbox="allow-scripts allow-same-origin"></iframe>
      </aside></div>
      <p class="project-document-error" role="alert"></p>
      <div class="modal-actions receipt-document-actions"><button type="button" class="btn-ghost" data-full-preview>ดูตัวอย่างเต็มจอ</button><button class="btn-primary" type="submit">พิมพ์ / บันทึก PDF</button></div>
    </form>`;
  const form = panel.querySelector("form");
  const workspace = form.querySelector('.receipt-live-workspace');
  const frame = form.querySelector('iframe');
  const status = form.querySelector('[data-live-status]');
  const values = () => Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
  const fieldKeys = { name: 'projectLeadName', phone: 'projectLeadPhone', headName: 'orgHeadName', clubTreasurer: 'clubTreasurerName', advisor: 'advisorName' };
  let activeField = '', initialized = false, previewTimer;
  function highlight(scroll = false) {
    const doc = frame.contentDocument;
    if (!doc) return;
    doc.querySelectorAll('.advance-active-field').forEach(node => node.classList.remove('advance-active-field'));
    const targets = [...doc.querySelectorAll('[data-pdf-field]')].filter(node => node.dataset.pdfField === fieldKeys[activeField] && node.getClientRects().length);
    targets.forEach(node => node.classList.add('advance-active-field'));
    if (scroll && frame.clientWidth && targets[0]) {
      const box = targets[0].getBoundingClientRect();
      if (box.top < 12 || box.bottom > frame.clientHeight - 12) frame.contentWindow.scrollBy(0, box.top - frame.clientHeight / 3);
    }
  }
  function updatePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      if (!form.isConnected || !frame.clientWidth) return;
      try {
        if (!initialized) {
          initialized = openPdfPrintWindow(project, frame.contentWindow, values(), { embedded: true, onReady: updatePreview });
          if (!initialized) throw new Error('ไม่พบแม่แบบเอกสาร');
        } else frame.contentWindow.updateAdvancePreview?.(values());
        highlight();
        status.textContent = '';
      } catch (reason) { status.textContent = reason.message || 'แสดงตัวอย่างไม่ได้ กรุณาลองอีกครั้ง'; }
    }, 100);
  }
  form.addEventListener('input', updatePreview);
  form.addEventListener('focusin', event => {
    if (!event.target.matches('input[name]')) return;
    activeField = event.target.name;
    form.querySelector('[data-live-field]').textContent = 'กำลังกรอก: ' + event.target.closest('label').childNodes[0].textContent.trim().replace(/\s*\*$/, '');
    highlight(true);
  });
  workspace.querySelectorAll('[data-live-view]').forEach(button => button.addEventListener('click', () => {
    workspace.dataset.view = button.dataset.liveView;
    workspace.querySelectorAll('[data-live-view]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
  }));
  let visible = false;
  new ResizeObserver(() => {
    const nextVisible = frame.clientWidth > 0;
    if (nextVisible && !visible) { updatePreview(); highlight(true); }
    visible = nextVisible;
  }).observe(frame);
  // Reuse cached account data; refresh the preview once if it arrives later.
  void ensureOrgAccountMap().then(updatePreview);
  form.querySelector('[data-full-preview]').addEventListener('click', () => {
    const dialog = document.createElement('dialog');
    dialog.className = 'receipt-full-preview';
    dialog.setAttribute('aria-label', 'ตัวอย่างเอกสารยืมรองจ่ายเต็มจอ');
    dialog.innerHTML = '<header><strong>ตัวอย่างเอกสารยืมรองจ่าย</strong><button type="button" class="modal-close" aria-label="ปิดตัวอย่างเอกสารและกลับไปแก้ไข" autofocus>✕</button></header><p>ตัวอย่างจากข้อมูลที่กรอก · ตรวจข้อมูลให้ครบก่อนพิมพ์</p><iframe title="ตัวอย่างเอกสารยืมรองจ่ายเต็มจอ" sandbox="allow-scripts allow-same-origin"></iframe>';
    document.body.appendChild(dialog);
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.addEventListener('close', () => { dialog.remove(); form.querySelector('[data-full-preview]').focus(); }, { once: true });
    dialog.showModal();
    if (!openPdfPrintWindow(project, dialog.querySelector('iframe').contentWindow, values(), { embedded: true })) {
      dialog.close();
      form.querySelector('[role="alert"]').textContent = 'ไม่พบแม่แบบเอกสาร';
    }
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const error = form.querySelector('[role="alert"]');
    const button = form.querySelector('[type="submit"]');
    error.textContent = "";
    if (button.disabled) return;
    if (!form.checkValidity()) {
      workspace.querySelector('[data-live-view="edit"]').click();
      form.reportValidity();
      return;
    }
    const signatureData = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
    const empty = [...form.querySelectorAll("input[required]")].find(input => !input.value.trim());
    if (empty) { workspace.querySelector('[data-live-view="edit"]').click(); error.textContent = "กรุณากรอกข้อมูลผู้ลงนามให้ครบถ้วน"; empty.focus(); return; }
    let printWin;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.textContent = "กำลังเตรียมเอกสาร…";
    try {
      printWin = window.open("", "_blank");
      if (!printWin) throw new Error("กรุณาอนุญาตหน้าต่างป๊อปอัป แล้วเปิดตัวอย่างอีกครั้ง");
      showProjectDocumentLoading(printWin);
      await downloadProjectPdf(project, signatureData, printWin, { requestPrint: true });
    } catch (reason) {
      if (printWin && !printWin.closed) printWin.close();
      error.textContent = reason.message || "ไม่สามารถสร้างเอกสารได้ กรุณาลองใหม่อีกครั้ง";
    } finally {
      button.disabled = false;
      button.removeAttribute("aria-busy");
      button.textContent = "พิมพ์ / บันทึก PDF";
    }
  });
}

function parsePdfDate(text) {
  if (!text) return null;
  const s = text.toString().trim();
  if (!s) return null;

  let m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) {
    const day = parseInt(m[1], 10);
    const mon = parseInt(m[2], 10) - 1;
    const yr = parseInt(m[3], 10);
    const d = new Date(yr, mon, day);
    return isNaN(d.getTime()) ? null : d;
  }

  m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (m) {
    const yr = parseInt(m[1], 10);
    const mon = parseInt(m[2], 10) - 1;
    const day = parseInt(m[3], 10);
    const d = new Date(yr, mon, day);
    return isNaN(d.getTime()) ? null : d;
  }

  const direct = new Date(s);
  return isNaN(direct.getTime()) ? null : direct;
}

function parseAmountNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const num = parseFloat(value.toString().replace(/,/g, ""));
  return isNaN(num) ? null : num;
}

function readThaiNumberGroup(num) {
  const units = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];
  const digits = ["", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
  let result = "";
  const str = num.toString();
  const len = str.length;

  for (let i = 0; i < len; i++) {
    const digit = parseInt(str.charAt(i), 10);
    const pos = len - i - 1;
    if (digit === 0) continue;

    if (pos === 0 && digit === 1 && len > 1) {
      result += "เอ็ด";
    } else if (pos === 1 && digit === 2) {
      result += "ยี่";
    } else if (pos === 1 && digit === 1) {
      result += "";
    } else {
      result += digits[digit];
    }
    result += units[pos];
  }

  return result;
}

function readThaiNumber(num) {
  if (num === 0) return "ศูนย์";
  if (num >= 1000000) {
    const million = Math.floor(num / 1000000);
    const rest = num % 1000000;
    const head = readThaiNumber(million) + "ล้าน";
    return rest ? head + readThaiNumber(rest) : head;
  }
  return readThaiNumberGroup(num);
}

function thaiBahtText(value) {
  const amount = parseAmountNumber(value);
  if (amount === null) return "";

  let intPart = Math.floor(amount);
  let satang = Math.round((amount - intPart) * 100);

  if (satang === 100) {
    intPart += 1;
    satang = 0;
  }

  const intText = readThaiNumber(intPart);
  if (satang === 0) {
    return `${intText}บาทถ้วน`;
  }

  const satangText = readThaiNumber(satang);
  return `${intText}บาท${satangText}สตางค์`;
}

function formatThaiDate(dateObj) {
  if (!dateObj || !(dateObj instanceof Date) || isNaN(dateObj.getTime())) return "";
  const dayMonth = new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "long"
  }).format(dateObj);
  const year = dateObj.getFullYear() + 543;
  return `วันที่ ${dayMonth} พ.ศ. ${year}`;
}

function formatThaiDateRange(startRaw, endRaw) {
  const startDate = parsePdfDate(startRaw);
  const endDate = parsePdfDate(endRaw);
  const startText = formatThaiDate(startDate);
  const endText = formatThaiDate(endDate);

  if (startText && endText) return `${startText} ถึง ${endText}`;
  return startText || endText || "";
}

function formatThaiDateNoPrefix(raw) {
  const parsed = parsePdfDate(raw);
  if (!parsed || isNaN(parsed.getTime())) return (raw || "").toString().trim();
  const dayMonth = new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "long"
  }).format(parsed);
  const year = parsed.getFullYear() + 543;
  return `${dayMonth} พ.ศ. ${year}`;
}

async function waitForPdfAssets(doc, rootEl) {
  if (doc.fonts) {
    try {
      await doc.fonts.load('14pt "THSarabunNew"');
      await doc.fonts.load('700 14pt "THSarabunNew"');
      await doc.fonts.ready;
    } catch (_error) {
      // Continue to print with the CSS fallback if the Font Loading API fails.
    }
  }

  const images = Array.from(rootEl.querySelectorAll("img"));
  await Promise.all(images.map((img) => {
    img.loading = "eager";
    if (img.complete) return Promise.resolve();
    return new Promise((resolve) => {
      img.addEventListener("load", resolve, { once: true });
      img.addEventListener("error", resolve, { once: true });
    });
  }));
}

function getAdvanceLoanStylesheetHref() {
  // Match the main page's deployed bundle instead of the unversioned SW cache.
  const version = window.sgcuAssetVersion || "20261029-advance-table-1";
  return `css/style.css?v=${encodeURIComponent(version)}`;
}

function createAdvanceLoanPreviewRoot(project, signatureData) {
  const data = buildPdfData(project, signatureData);
  const tempRoot = pdfRootEl.cloneNode(true);
  tempRoot.id = "pdfRootPrint";
  tempRoot.removeAttribute("aria-hidden");
  tempRoot.style.position = "static";
  tempRoot.style.left = "0";
  tempRoot.style.top = "0";
  tempRoot.style.visibility = "visible";
  tempRoot.style.pointerEvents = "auto";

  fillPdfFields(data, tempRoot);
  applyThaiSegmentation(tempRoot);
  setupPdfSignatures(tempRoot, project);

  const baseHref = new URL(".", window.location.href).href;
  tempRoot.querySelectorAll("img").forEach((img) => {
    img.loading = "eager";
    img.src = new URL(img.getAttribute("src"), baseHref).href;
  });

  return tempRoot;
}

function openPdfPrintWindow(project, printWin, signatureData, { embedded = false, requestPrint = false, onReady } = {}) {
  if (!pdfRootEl) return false;
  const tempRoot = createAdvanceLoanPreviewRoot(project, signatureData);
  const docTitle = escapeHtml(buildPdfTitle(project));
  const cssHref = getAdvanceLoanStylesheetHref();
  const baseHref = new URL('.', window.location.href).href;
  let hasPrepared = false;
  let fallbackTimer = 0;
  const preparePreview = async () => {
    if (hasPrepared || printWin.closed || (embedded && !printWin.frameElement?.isConnected)) return;
    hasPrepared = true;
    if (fallbackTimer) window.clearTimeout(fallbackTimer);
    const previewStage = printWin.document.querySelector(".pdf-preview-stage");
    let previewRoot = printWin.document.getElementById("pdfRootPrint");
    await waitForPdfAssets(printWin.document, previewRoot);
    if (printWin.closed || (embedded && !printWin.frameElement?.isConnected)) return;
    fitAdvanceLoanSignatures(previewRoot);
    const fitPreview = () => {
      if (!previewStage || printWin.matchMedia("print").matches) return;
      const pageWidth = previewRoot.offsetWidth;
      const viewportWidth = printWin.visualViewport?.width
        || printWin.document.documentElement.clientWidth
        || printWin.innerWidth;
      const availableWidth = Math.max(0, viewportWidth - 24);
      const scale = pageWidth > 0 ? Math.min(1, availableWidth / pageWidth) : 1;
      previewRoot.style.transform = `scale(${scale})`;
      previewStage.style.width = `${pageWidth * scale}px`;
      previewStage.style.height = `${previewRoot.scrollHeight * scale}px`;
    };
    fitPreview();
    printWin.addEventListener("resize", fitPreview);
    if (embedded) {
      printWin.updateAdvancePreview = (values) => {
        const scrollX = printWin.scrollX, scrollY = printWin.scrollY;
        const next = printWin.document.importNode(createAdvanceLoanPreviewRoot(project, values), true);
        // Reserve the loaded banner's size before measuring freshly cloned pages.
        // Cached images still become complete asynchronously after insertion.
        const images = [...previewRoot.querySelectorAll('img')];
        next.querySelectorAll('img').forEach((image, index) => {
          const loaded = images[index];
          if (loaded?.naturalWidth && loaded.naturalHeight) {
            image.width = loaded.naturalWidth;
            image.height = loaded.naturalHeight;
          }
        });
        previewRoot.replaceWith(next);
        previewRoot = next;
        fitAdvanceLoanSignatures(previewRoot);
        fitPreview();
        printWin.scrollTo(scrollX, scrollY);
      };
      onReady?.();
      return;
    }
    printWin.focus();
    const printButton = printWin.document.getElementById("advancePrintButton");
    printButton.disabled = false;
    printButton.textContent = "พิมพ์ / บันทึก PDF";
    printButton.onclick = () => printWin.print();
    if (requestPrint) printWin.print();
  };

  // document.open clears window listeners; bind after it and before close.
  printWin.document.open();
  printWin.onload = () => {
    void preparePreview();
  };
  printWin.document.write(`
    <!doctype html>
    <html lang="th" data-theme="${document.documentElement.dataset.theme === "dark" ? "dark" : "light"}">
      <head>
        <meta charset="UTF-8" />
        <base href="${baseHref}" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>${docTitle}</title>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Kanit:wght@300;400;500;600;700&amp;display=swap" />
        <link rel="stylesheet" href="${cssHref}" />
        <style>
          body { margin: 0; background: radial-gradient(circle at top right, #fff1f2, #fdf2ff 45%, #fff7f0 100%); font-family: "THSarabunNew", "TH Sarabun New", serif; }
          .pdf-root { position: static !important; left: 0 !important; top: 0 !important; transform-origin: top left; }
          .pdf-preview-stage { margin: 24px auto; overflow: hidden; }
          ${embedded ? '.receipt-toolbar { display: none !important; } body { background: #eef0f3; } .pdf-preview-stage { margin: 8px auto; } .advance-active-field { position: relative; } .advance-active-field::after { content: ""; position: absolute; inset: -.6mm 0 .6mm; background: rgba(236,72,153,.10); border: 1.5px solid #ec4899; border-radius: 2px; pointer-events: none; }' : ''}
          @media screen {
            .pdf-root > section { min-height: 297mm; margin: 0 0 18px; background: #fff; box-shadow: 0 8px 28px rgba(15, 23, 42, 0.16); box-sizing: border-box; overflow: hidden; }
            .pdf-root > section:last-child { margin-bottom: 0; }
          }
          @media print {
            body { background: #fff; }
            .advance-active-field::after { display: none; }
            .receipt-toolbar { display: none !important; }
            .pdf-preview-stage { display: contents; width: auto !important; height: auto !important; margin: 0; overflow: visible; }
            .pdf-root { transform: none !important; }
            .pdf-root > section { margin: 0; box-shadow: none; overflow: visible; }
          }
        </style>
      </head>
      <body><nav class="receipt-toolbar" aria-label="เครื่องมือเอกสาร"><div class="receipt-toolbar-inner">
        <div class="receipt-project-info"><div class="receipt-project-meta"><span class="receipt-project-code">${escapeHtml(String(project.code || "โครงการ"))}</span><span>ตัวอย่างเอกสารยืมรองจ่าย</span></div><div class="receipt-project-name">${escapeHtml(String(project.name || ""))}</div></div>
        <div class="receipt-toolbar-actions"><button class="receipt-ui-button receipt-ui-secondary" type="button" onclick="if(window.opener&&!window.opener.closed){window.opener.focus();window.close();}else{window.location.href='${baseHref}';}">← กลับไปแก้ไข</button><button class="receipt-ui-button receipt-ui-primary" type="button" id="advancePrintButton" disabled>กำลังเตรียมเอกสาร…</button></div>
      </div></nav><main class="pdf-preview-stage">${tempRoot.outerHTML}</main></body>
    </html>
  `);
  printWin.document.close();
  if (!embedded) fallbackTimer = window.setTimeout(() => {
    void preparePreview();
  }, 250);

  return true;
}

function downloadPdfInSameTab(project, signatureData) {
  if (!pdfRootEl) return false;

  const data = buildPdfData(project, signatureData);
  const pdfFileTitle = buildPdfTitle(project);
  const docTitle = escapeHtml(pdfFileTitle);
  const tempRoot = pdfRootEl.cloneNode(true);
  tempRoot.id = "pdfRootInline";
  tempRoot.removeAttribute("aria-hidden");
  tempRoot.style.position = "static";
  tempRoot.style.left = "0";
  tempRoot.style.top = "0";
  tempRoot.style.visibility = "visible";
  tempRoot.style.pointerEvents = "auto";

  fillPdfFields(data, tempRoot);
  applyThaiSegmentation(tempRoot);
  setupPdfSignatures(tempRoot, project);

  const iframe = document.createElement("iframe");
  iframe.className = "pdf-print-frame";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow.document;
  const baseHref = new URL(".", window.location.href).href;
  let hasPrinted = false;
  let fallbackTimer = 0;
  const doPrint = async () => {
    if (hasPrinted) return;
    hasPrinted = true;
    if (fallbackTimer) window.clearTimeout(fallbackTimer);
    doc.body.appendChild(tempRoot);
    await waitForPdfAssets(doc, tempRoot);
    fitAdvanceLoanSignatures(tempRoot);
    const originalPageTitle = document.title;
    let hasRestoredTitle = false;
    const restorePageTitle = () => {
      if (hasRestoredTitle) return;
      hasRestoredTitle = true;
      document.title = originalPageTitle;
      window.removeEventListener("afterprint", restorePageTitle);
    };
    document.title = pdfFileTitle;
    window.addEventListener("afterprint", restorePageTitle, { once: true });
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => {
      restorePageTitle();
      iframe.remove();
    }, 1500);
  };

  // Bind before writing the iframe document. Some browsers complete the load
  // synchronously after doc.close(), which previously left the button doing nothing.
  iframe.onload = () => {
    void doPrint();
  };

  doc.open();
  doc.write(`
    <!doctype html>
    <html lang="th">
      <head>
        <meta charset="UTF-8" />
        <base href="${baseHref}" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>${docTitle}</title>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Kanit:wght@300;400;500;600;700&amp;display=swap" />
        <link rel="stylesheet" href="${getAdvanceLoanStylesheetHref()}" />
        <style>
          body { margin: 0; background: #fff; font-family: "THSarabunNew", "TH Sarabun New", serif; }
          .pdf-root { position: static !important; left: 0 !important; top: 0 !important; }
        </style>
      </head>
      <body></body>
    </html>
  `);
  doc.close();
  fallbackTimer = window.setTimeout(() => {
    void doPrint();
  }, 250);

  return true;
}
