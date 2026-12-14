/**
 * FişAnalytics — Bounded Institutional Toast Stack, Re-Entry-Safe Confirm Modal & HTML Escaping
 * Prevents DOM accumulation (max 4 toasts), clears timers on dismiss, and guards concurrent confirms (P1-5).
 */

import { t } from "./i18n.js";

const MAX_TOASTS = 4;
let _activeConfirmCleanup = null;

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function showToast(message, type = "info", durationMs = 4500) {
  const stack = document.getElementById("toastStack");
  if (!stack || !message) return;

  // Deduplicate identical active message
  for (const child of stack.children) {
    if (child.dataset.msg === message) return;
  }

  // Enforce strict cap of 4 mounted toasts
  while (stack.children.length >= MAX_TOASTS) {
    stack.firstElementChild?.remove();
  }

  const toast = document.createElement("div");
  toast.className = `toast-item toast-${type}`;
  toast.setAttribute("role", "status");
  toast.dataset.msg = message;

  const text = document.createElement("span");
  text.textContent = message;

  let timer = null;
  const dismiss = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    toast.remove();
  };

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "toast-close";
  closeBtn.setAttribute("aria-label", "Dismiss");
  closeBtn.innerHTML = "&times;";
  closeBtn.addEventListener("click", dismiss);

  toast.appendChild(text);
  toast.appendChild(closeBtn);
  stack.appendChild(toast);

  const ttl = type === "error" ? Math.max(durationMs, 9000) : durationMs;
  if (ttl > 0) {
    timer = setTimeout(dismiss, ttl);
  }
}

export function confirmDialog({ title, message, confirmLabel, danger = false }) {
  // Clean up any previously open confirmation dialog so listeners never stack (P1-5)
  if (typeof _activeConfirmCleanup === "function") {
    _activeConfirmCleanup(false);
  }

  return new Promise((resolve) => {
    const modal = document.getElementById("confirmModal");
    const titleEl = document.getElementById("confirmModalTitle");
    const msgEl = document.getElementById("confirmModalMessage");
    const cancelBtn = document.getElementById("confirmModalCancel");
    const okBtn = document.getElementById("confirmModalOk");

    if (!modal || !titleEl || !msgEl || !cancelBtn || !okBtn) {
      resolve(window.confirm(message));
      return;
    }

    titleEl.textContent = title;
    msgEl.textContent = message;
    cancelBtn.textContent = t("btn_cancel");
    okBtn.textContent = confirmLabel || t("btn_confirm");
    okBtn.className = `btn ${danger ? "btn-danger" : "btn-primary"}`;
    modal.hidden = false;
    cancelBtn.focus();

    function finish(result) {
      _activeConfirmCleanup = null;
      modal.hidden = true;
      cancelBtn.removeEventListener("click", onCancel);
      okBtn.removeEventListener("click", onOk);
      document.removeEventListener("keydown", onKey);
      resolve(result);
    }

    function onCancel() {
      finish(false);
    }
    function onOk() {
      finish(true);
    }
    function onKey(e) {
      if (e.key === "Escape") finish(false);
    }

    _activeConfirmCleanup = finish;
    cancelBtn.addEventListener("click", onCancel);
    okBtn.addEventListener("click", onOk);
    document.addEventListener("keydown", onKey);
  });
}
