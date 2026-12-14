/**
 * FişAnalytics — Layer 1 Multi-File Upload Queue, Clipboard Paste & Deduplication (FR-1.1)
 */

import { authFetch, formatErrorDetail } from "./auth-client.js";
import { ALLOWED_EXTENSIONS, MAX_UPLOAD_SIZE_BYTES } from "./config.js";
import { t } from "./i18n.js";
import { showToast } from "./toast.js";

export function initUpload({ onUploaded, onOpenExisting, isWorkspaceActive }) {
  const dropzone = document.getElementById("uploadDropzone");
  const fileInput = document.getElementById("receiptFileInput");
  const idleView = document.getElementById("uploadIdle");
  const busyView = document.getElementById("uploadBusy");
  const busyText = document.getElementById("uploadBusyText");
  const feedbackEl = document.getElementById("uploadFeedback");

  if (!dropzone || !fileInput) return { setCompact: () => {} };

  function setBusy(busy, label = "") {
    idleView.hidden = busy;
    busyView.hidden = !busy;
    if (busyText) busyText.textContent = label || t("upload_processing");
    dropzone.classList.toggle("is-busy", busy);
    fileInput.disabled = busy;
  }

  function showFeedback(type, message, duplicateId = null) {
    feedbackEl.hidden = false;
    feedbackEl.className = `inline-alert alert-${type}`;
    feedbackEl.innerHTML = "";

    const span = document.createElement("span");
    span.textContent = message;
    feedbackEl.appendChild(span);

    const actions = document.createElement("div");
    actions.className = "alert-actions";

    if (duplicateId && typeof onOpenExisting === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-sm btn-outline";
      btn.textContent = t("upload_duplicate_action");
      btn.addEventListener("click", () => {
        feedbackEl.hidden = true;
        onOpenExisting(duplicateId);
      });
      actions.appendChild(btn);
    }

    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "alert-dismiss-btn";
    dismiss.setAttribute("aria-label", "Dismiss");
    dismiss.innerHTML = "&times;";
    dismiss.addEventListener("click", () => {
      feedbackEl.hidden = true;
    });
    actions.appendChild(dismiss);
    feedbackEl.appendChild(actions);
  }

  function clearFeedback() {
    feedbackEl.hidden = true;
    feedbackEl.textContent = "";
  }

  async function uploadSingleFile(file) {
    const lower = (file.name || "").toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext)) ||
      ["image/jpeg", "image/png", "application/pdf"].includes(file.type);
    if (!validExt) {
      return { status: "error", message: t("upload_err_format") };
    }
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      return { status: "error", message: t("upload_err_size") };
    }

    const formData = new FormData();
    const fallbackName = file.type === "image/png" ? "pasted-receipt.png" : file.type === "application/pdf" ? "receipt.pdf" : "receipt.jpg";
    formData.append("file", file, file.name || fallbackName);

    const resp = await authFetch("/api/v1/receipts/upload", {
      method: "POST",
      body: formData,
    });
    const payload = await resp.json().catch(() => ({}));

    if (resp.status === 409 && payload?.detail?.code === "DUPLICATE_RECEIPT") {
      return {
        status: "duplicate",
        message: payload.detail.message || t("upload_toast_duplicate"),
        existingId: payload.detail.existing_receipt_id,
      };
    }

    if (!resp.ok) {
      return {
        status: "error",
        message: formatErrorDetail(payload, `Upload failed (HTTP ${resp.status}).`),
      };
    }

    return { status: "ok", receipt: payload };
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length || dropzone.classList.contains("is-busy")) return;
    clearFeedback();

    let lastUploaded = null;
    let okCount = 0;
    let dupCount = 0;
    let errCount = 0;
    let lastDuplicate = null;
    let lastError = null;

    setBusy(true);
    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const prefix = files.length > 1 ? `[${i + 1}/${files.length}] ${f.name || "receipt"} — ` : "";
        setBusy(true, `${prefix}${t("upload_processing")}`);
        try {
          const res = await uploadSingleFile(f);
          if (res.status === "ok") {
            okCount++;
            lastUploaded = res.receipt;
          } else if (res.status === "duplicate") {
            dupCount++;
            lastDuplicate = res;
          } else {
            errCount++;
            lastError = res.message;
          }
        } catch (err) {
          errCount++;
          lastError = err.message || "Network error while uploading receipt.";
        }
      }

      setBusy(false);
      fileInput.value = "";

      if (lastUploaded && typeof onUploaded === "function") {
        await onUploaded(lastUploaded);
      }

      if (files.length === 1) {
        if (okCount === 1 && lastUploaded) {
          const msg = lastUploaded.status === "VERIFIED"
            ? `${t("upload_toast_verified")}: ${lastUploaded.merchant_name || t("list_untitled")}`
            : `${t("upload_toast_review")}: ${lastUploaded.merchant_name || t("list_untitled")}`;
          showToast(msg, lastUploaded.status === "VERIFIED" ? "success" : "warning");
        } else if (lastDuplicate) {
          showFeedback("warning", lastDuplicate.message, lastDuplicate.existingId);
        } else if (lastError) {
          showFeedback("error", lastError);
        }
      } else {
        const parts = [];
        if (okCount) parts.push(`${okCount} extracted`);
        if (dupCount) parts.push(`${dupCount} duplicate skipped`);
        if (errCount) parts.push(`${errCount} failed`);
        showToast(parts.join(" · "), errCount ? "warning" : "success");
        if (lastDuplicate) {
          showFeedback("warning", lastDuplicate.message, lastDuplicate.existingId);
        } else if (lastError) {
          showFeedback("error", lastError);
        }
      }
    } finally {
      setBusy(false);
      fileInput.value = "";
    }
  }

  dropzone.addEventListener("click", (e) => {
    if (e.target === fileInput || dropzone.classList.contains("is-busy")) return;
    fileInput.click();
  });

  dropzone.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && !dropzone.classList.contains("is-busy")) {
      e.preventDefault();
      fileInput.click();
    }
  });

  fileInput.addEventListener("change", () => {
    if (fileInput.files?.length) handleFiles(fileInput.files);
  });

  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("is-dragover");
  });

  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("is-dragover");
  });

  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("is-dragover");
    if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
  });

  // Clipboard paste support (Ctrl+V screenshot of a receipt directly inside Workspace)
  document.addEventListener("paste", (e) => {
    if (typeof isWorkspaceActive === "function" && !isWorkspaceActive()) return;
    const tag = (document.activeElement?.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const items = Array.from(e.clipboardData?.items || []);
    const pastedFiles = items
      .filter((it) => it.kind === "file")
      .map((it) => it.getAsFile())
      .filter(Boolean);
    if (pastedFiles.length) {
      e.preventDefault();
      handleFiles(pastedFiles);
    }
  });

  return {
    setCompact(compact) {
      dropzone.classList.toggle("is-compact", Boolean(compact));
    },
    reset() {
      clearFeedback();
      setBusy(false);
      fileInput.value = "";
    },
  };
}
