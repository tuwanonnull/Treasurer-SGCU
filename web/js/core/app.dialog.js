/* Dialog and focus-trap helpers shared across feature modules */
const SGCU_DIALOG = (() => {
  const focusTrapHandlers = new Map();
  let deleteConfirmationOpen = false;
  let activeModalEl = null;
  let lastModalFocusedEl = null;
  let lastMenuFocusedEl = null;
  let scrollUnlockTimer = null;

  const focusableSelector =
    "a[href], button:not([disabled]), input:not([disabled]):not([type='hidden']), " +
    "select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

  function getFocusableElements(container) {
    if (!container) return [];
    return Array.from(container.querySelectorAll(focusableSelector)).filter(
      (el) => el.offsetParent !== null && !el.hasAttribute("disabled")
    );
  }

  function enableFocusTrap(container) {
    if (!container || focusTrapHandlers.has(container)) return;
    const handler = (e) => {
      if (e.key !== "Tab") return;
      const focusables = getFocusableElements(container);
      if (!focusables.length) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const isShift = e.shiftKey;
      if (isShift && document.activeElement === first) {
        last.focus();
        e.preventDefault();
      } else if (!isShift && document.activeElement === last) {
        first.focus();
        e.preventDefault();
      }
    };
    container.addEventListener("keydown", handler);
    focusTrapHandlers.set(container, handler);
  }

  function disableFocusTrap(container) {
    const handler = focusTrapHandlers.get(container);
    if (!handler) return;
    container.removeEventListener("keydown", handler);
    focusTrapHandlers.delete(container);
  }

  function openDialog(modalEl, options = {}) {
    if (!modalEl) return;
    clearTimeout(scrollUnlockTimer);
    const root = document.documentElement;
    if (!root.classList.contains("has-modal-scroll-lock")) {
      const gutter = Math.max(0, window.innerWidth - root.getBoundingClientRect().width);
      root.style.setProperty("--modal-scrollbar-width", `${gutter}px`);
      root.classList.add("has-modal-scroll-lock");
    }
    lastModalFocusedEl = document.activeElement;
    modalEl.classList.add("show");
    modalEl.setAttribute("aria-hidden", "false");
    if (!modalEl.hasAttribute("tabindex")) modalEl.setAttribute("tabindex", "-1");
    document.body.classList.add("has-modal");
    activeModalEl = modalEl;

    enableFocusTrap(modalEl);

    const target = options.focusSelector
      ? modalEl.querySelector(options.focusSelector)
      : null;
    const fallback = getFocusableElements(modalEl)[0];
    const focusTarget = target || fallback || modalEl;
    if (focusTarget && typeof focusTarget.focus === "function") {
      focusTarget.focus({ preventScroll: true });
    }
  }

  function closeDialog(modalEl) {
    if (!modalEl) return;
    modalEl.classList.remove("show");
    modalEl.setAttribute("aria-hidden", "true");
    disableFocusTrap(modalEl);
    if (activeModalEl === modalEl) activeModalEl = null;
    // Keep the backdrop covering the viewport until its exit animation ends.
    clearTimeout(scrollUnlockTimer);
    scrollUnlockTimer = setTimeout(() => {
      if (document.querySelector(".modal.show")) return;
      document.body.classList.remove("has-modal");
      document.documentElement.classList.remove("has-modal-scroll-lock");
      document.documentElement.style.removeProperty("--modal-scrollbar-width");
    }, 400);
    if (lastModalFocusedEl && typeof lastModalFocusedEl.focus === "function") {
      lastModalFocusedEl.focus({ preventScroll: true });
    }
  }

  function getActiveDialog() {
    return activeModalEl;
  }

  function setMobileMenuState(menuEl, buttonEl, isExpanded) {
    if (!menuEl || !buttonEl) return;
    menuEl.classList.toggle("show", isExpanded);
    menuEl.setAttribute("aria-hidden", isExpanded ? "false" : "true");
    buttonEl.setAttribute("aria-expanded", isExpanded ? "true" : "false");
    if (!menuEl.hasAttribute("tabindex")) menuEl.setAttribute("tabindex", "-1");
    document.body.classList.toggle("mobile-menu-open", isExpanded);
    window.dispatchEvent(new CustomEvent("sgcu:mobile-menu-state", { detail: { isExpanded } }));

    if (isExpanded) {
      lastMenuFocusedEl = document.activeElement;
      enableFocusTrap(menuEl);
      const focusable = getFocusableElements(menuEl);
      if (focusable[0]) {
        focusable[0].focus({ preventScroll: true });
      } else {
        menuEl.focus({ preventScroll: true });
      }
    } else {
      disableFocusTrap(menuEl);
      if (lastMenuFocusedEl && typeof lastMenuFocusedEl.focus === "function") {
        lastMenuFocusedEl.focus({ preventScroll: true });
      }
    }
  }

  // Native top-layer dialog keeps a confirmation above an existing editor.
  function confirmDeletion({ title = "ยืนยันการลบรายการ", message, subtitle, dialogClass, confirmLabel = "ลบรายการ", cancelLabel = "ยกเลิก" } = {}) {
    if (deleteConfirmationOpen) return Promise.resolve(false);
    deleteConfirmationOpen = true;
    const previousFocus = document.activeElement;
    const dialog = document.createElement("dialog");
    dialog.id = "sharedDeleteConfirmDialog";
    if (dialogClass) dialog.className = dialogClass;
    dialog.setAttribute("aria-labelledby", "sharedDeleteConfirmTitle");
    dialog.setAttribute("aria-describedby", "sharedDeleteConfirmMessage");
    dialog.innerHTML = `
      <div class="modal-header">
        <h3 id="sharedDeleteConfirmTitle" class="modal-title"></h3>
        <button class="modal-close" type="button" data-cancel aria-label="ปิด">×</button>
      </div>
      <div id="sharedDeleteConfirmMessage" class="delete-confirm-warning"></div>
      <div class="modal-actions">
        <button class="btn-ghost" type="button" data-cancel autofocus>ยกเลิก</button>
        <button class="btn-primary" type="button" data-confirm></button>
      </div>`;
    dialog.querySelector(".modal-title").textContent = title;
    if (subtitle) {
      const heading = dialog.querySelector(".modal-title");
      const group = document.createElement("div");
      const detail = document.createElement("div");
      detail.className = "modal-subtitle";
      detail.textContent = subtitle;
      heading.replaceWith(group);
      group.append(heading, detail);
    }
    dialog.querySelector(".delete-confirm-warning").textContent = message || "ต้องการลบรายการนี้ใช่หรือไม่";
    dialog.querySelector("[data-confirm]").textContent = confirmLabel;
    dialog.querySelector("[autofocus]").textContent = cancelLabel;
    document.body.appendChild(dialog);
    return new Promise(resolve => {
      const finish = () => {
        const confirmed = dialog.returnValue === "confirm";
        dialog.remove();
        deleteConfirmationOpen = false;
        if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
        resolve(confirmed);
      };
      dialog.addEventListener("close", finish, { once: true });
      dialog.querySelectorAll("[data-cancel]").forEach(button => {
        button.addEventListener("click", () => dialog.close("cancel"));
      });
      dialog.querySelector("[data-confirm]").addEventListener("click", () => dialog.close("confirm"));
      dialog.addEventListener("keydown", event => {
        // Do not let the app's Escape handler close the editor underneath.
        if (event.key === "Escape") event.stopPropagation();
      });
      dialog.addEventListener("cancel", event => {
        event.preventDefault();
        dialog.close("cancel");
      });
      let pointerStartedOutside = false;
      const outside = event => {
        const rect = dialog.getBoundingClientRect();
        return event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom);
      };
      dialog.addEventListener("pointerdown", event => { pointerStartedOutside = outside(event); });
      dialog.addEventListener("click", event => {
        if (pointerStartedOutside && outside(event)) dialog.close("cancel");
        pointerStartedOutside = false;
      });
      try {
        dialog.showModal();
        dialog.querySelector("[autofocus]").focus();
      } catch {
        dialog.returnValue = "cancel";
        finish();
      }
    });
  }

  return {
    confirmDeletion,
    confirmDiscardChanges: (options = {}) => confirmDeletion({
      title: "มีข้อมูลที่ยังไม่ได้บันทึก",
      message: "หากออกจากหน้าต่างนี้ การแก้ไขที่ยังไม่ได้บันทึกจะหายไป",
      confirmLabel: "ออกโดยไม่บันทึก",
      cancelLabel: "แก้ไขต่อ",
      ...options
    }),
    closeDialog,
    getActiveDialog,
    openDialog,
    setMobileMenuState
  };
})();

const openDialog = SGCU_DIALOG.openDialog;
const closeDialog = SGCU_DIALOG.closeDialog;
const getActiveDialog = SGCU_DIALOG.getActiveDialog;
const setMobileMenuState = SGCU_DIALOG.setMobileMenuState;
