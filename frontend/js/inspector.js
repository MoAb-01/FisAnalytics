/**
 * FişAnalytics — Layer 1 2D [0, 1000] Visual Inspector & KDV Review Form (FR-1.2)
 * Performance & Anti-Flicker Hardened:
 *  - Delegated listeners on itemsBody & svgEl (zero per-row/per-box closures at 100+ items)
 *  - O(1) active box highlighting + O(1) SVG box deletion + DocumentFragment batching
 *  - Guarded img.decode() sequence check + error fallback + skip image re-fetch on same-receipt Save
 *  - Aspect-ratio reserved stage + natural-pixel 100%/150%/200% zoom vs Fit
 */

import { authFetch, fetchAuthorizedBlobUrl, formatErrorDetail } from "./auth-client.js";
import { CONFIDENCE_THRESHOLD, KDV_TIERS, RECEIPT_CATEGORIES } from "./config.js";
import { formatTRY, t, translateCategory } from "./i18n.js";
import { confirmDialog, showToast } from "./toast.js";

const FIELD_INPUT_IDS = {
  merchant_name: "editMerchant",
  receipt_date: "editDate",
  subtotal: "editSubtotal",
  vat_total: "editVat",
  grand_total: "editTotal",
};

export function createInspector({ onSaved, onDeleted, onRequestNextReview }) {
  const emptyState = document.getElementById("inspectorEmpty");
  const activeState = document.getElementById("inspectorActive");
  const viewerScroll = document.getElementById("viewerScrollStage");
  const imgSkeleton = document.getElementById("inspectorImgSkeleton");
  const stageWrap = document.getElementById("receiptStageWrap");
  const imgEl = document.getElementById("inspectorImage");
  const svgEl = document.getElementById("bboxOverlaySvg");
  const zoomBar = document.getElementById("viewerZoomBar");

  const toggleBoxesBtn = document.getElementById("toggleBoxesBtn");
  const toggleLabelsBtn = document.getElementById("toggleLabelsBtn");
  const rawFileBtn = document.getElementById("downloadRawBtn");
  const statusPill = document.getElementById("inspectorStatusPill");
  const reasonsList = document.getElementById("verificationReasons");
  const mathBar = document.getElementById("liveMathBar");
  const mathText = document.getElementById("liveMathText");
  const mathHelpers = document.getElementById("liveMathHelpers");

  const formEl = document.getElementById("receiptEditForm");
  const inpMerchant = document.getElementById("editMerchant");
  const inpCategory = document.getElementById("editCategory");
  const inpDate = document.getElementById("editDate");
  const inpSubtotal = document.getElementById("editSubtotal");
  const inpVat = document.getElementById("editVat");
  const inpTotal = document.getElementById("editTotal");
  const itemsBody = document.getElementById("editItemsBody");
  const itemsSumCell = document.getElementById("itemsSumCell");
  const itemsDeltaBadge = document.getElementById("itemsDeltaBadge");
  const addItemBtn = document.getElementById("addItemRowBtn");
  const saveBtn = document.getElementById("saveVerifyBtn");
  const saveNextBtn = document.getElementById("saveNextReviewBtn");
  const unsavedBadge = document.getElementById("unsavedBadge");
  const deleteBtn = document.getElementById("deleteReceiptBtn");
  const saveFeedback = document.getElementById("inspectorFeedback");

  let currentReceipt = null;
  let currentBlobUrl = null;
  let currentBlobReceiptId = null;
  let showBoxes = true;
  let showAllLabels = false;
  let activeKey = null;
  let prevActiveGroup = null;
  let prevActiveTarget = null;

  let loadSeq = 0;
  let currentImgSeq = 0;
  let nextRowKey = 0;
  let imgNaturalW = 1000;
  let imgNaturalH = 1000;
  let zoomPct = 0; // 0 = Fit container width
  let isDirty = false;
  let advanceAfterSave = false;

  function populateCategoryOptions() {
    const prev = inpCategory.value;
    inpCategory.innerHTML = "";
    const frag = document.createDocumentFragment();
    RECEIPT_CATEGORIES.forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = translateCategory(cat);
      frag.appendChild(opt);
    });
    inpCategory.appendChild(frag);
    if (prev && RECEIPT_CATEGORIES.includes(prev)) inpCategory.value = prev;
  }
  populateCategoryOptions();

  function setDirty(dirty) {
    isDirty = dirty;
    if (unsavedBadge) unsavedBadge.hidden = !dirty;
  }

  function revokeBlob() {
    if (currentBlobUrl) {
      URL.revokeObjectURL(currentBlobUrl);
      currentBlobUrl = null;
      currentBlobReceiptId = null;
    }
  }

  function applyZoom(pct) {
    zoomPct = pct;
    if (pct === 0) {
      stageWrap.style.width = "100%";
    } else {
      const px = Math.round((imgNaturalW || 680) * (pct / 100));
      stageWrap.style.width = `${Math.max(280, px)}px`;
    }
    zoomBar?.querySelectorAll("[data-zoom]").forEach((b) => {
      b.classList.toggle("is-active", Number(b.dataset.zoom) === pct);
    });
  }

  zoomBar?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-zoom]");
    if (!btn) return;
    applyZoom(Number(btn.dataset.zoom));
  });

  function fieldDisplayLabel(fieldKey) {
    return t(`field_${fieldKey}`) || fieldKey;
  }

  function toDatetimeLocal(isoStr) {
    if (!isoStr) return "";
    return String(isoStr).slice(0, 16);
  }

  function getItemRows() {
    return [...itemsBody.querySelectorAll("tr[data-item-row='1']")];
  }

  function updateEmptyItemsRow() {
    const existingEmpty = itemsBody.querySelector("tr.items-empty-row");
    const hasRows = itemsBody.querySelector("tr[data-item-row='1']") !== null;
    if (!hasRows && !existingEmpty) {
      const tr = document.createElement("tr");
      tr.className = "items-empty-row";
      tr.innerHTML = `<td colspan="5" class="empty-muted">${t("form_items_empty")}</td>`;
      itemsBody.appendChild(tr);
    } else if (hasRows && existingEmpty) {
      existingEmpty.remove();
    }
  }

  function updateItemsSumFooter() {
    const rows = getItemRows();
    const sum = rows.reduce((acc, tr) => acc + (parseFloat(tr.querySelector(".item-total").value) || 0), 0);
    itemsSumCell.textContent = formatTRY(sum);
    const grand = parseFloat(inpTotal.value);
    if (rows.length > 0 && Number.isFinite(grand) && grand > 0) {
      const diff = Math.abs(sum - grand);
      if (diff > 0.02) {
        itemsDeltaBadge.hidden = false;
        itemsDeltaBadge.textContent = `Δ ${diff.toFixed(2)} TRY`;
      } else {
        itemsDeltaBadge.hidden = true;
      }
    } else {
      itemsDeltaBadge.hidden = true;
    }
  }

  function syncTotalsFromItems() {
    const rows = getItemRows();
    if (!rows.length) return;
    let grand = 0;
    let vatSum = 0;
    let hasAnyVat = false;
    rows.forEach((tr) => {
      const lineTot = parseFloat(tr.querySelector(".item-total").value) || 0;
      const vatStr = tr.querySelector(".item-vat").value;
      grand += lineTot;
      if (vatStr !== "") {
        hasAnyVat = true;
        const rate = parseFloat(vatStr);
        vatSum += lineTot * (rate / (100 + rate));
      }
    });
    grand = Number(grand.toFixed(2));
    inpTotal.value = grand.toFixed(2);
    if (hasAnyVat) {
      vatSum = Number(vatSum.toFixed(2));
      inpVat.value = vatSum.toFixed(2);
      inpSubtotal.value = Math.max(0, grand - vatSum).toFixed(2);
    }
    setDirty(true);
    updateItemsSumFooter();
    updateLiveMathIndicator();
  }

  function updateLiveMathIndicator() {
    const sub = parseFloat(inpSubtotal.value);
    const vat = parseFloat(inpVat.value);
    const tot = parseFloat(inpTotal.value);
    const hasItems = itemsBody.querySelector("tr[data-item-row='1']") !== null;

    const validNums = Number.isFinite(sub) && Number.isFinite(vat) && Number.isFinite(tot) && tot > 0;
    const diff = validNums ? Math.abs((sub + vat) - tot) : NaN;
    const ok = validNums && diff <= 0.02;

    mathBar.className = `math-indicator ${ok ? "is-ok" : "is-fail"}`;
    if (ok) {
      mathText.textContent = `${t("math_ok")} (${sub.toFixed(2)} + ${vat.toFixed(2)} = ${tot.toFixed(2)})`;
      mathHelpers.innerHTML = "";
    } else {
      mathText.textContent = validNums ? `${t("math_fail")} (Δ ${diff.toFixed(2)} TRY)` : t("math_fail");
      mathHelpers.innerHTML = "";
      const frag = document.createDocumentFragment();
      if (Number.isFinite(tot) && Number.isFinite(vat) && tot >= vat && tot > 0) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "math-fix-btn";
        b.dataset.mathAction = "fix_sub";
        b.textContent = t("math_fix_sub");
        frag.appendChild(b);
      }
      if (Number.isFinite(tot) && Number.isFinite(sub) && tot >= sub && tot > 0) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "math-fix-btn";
        b.dataset.mathAction = "fix_vat";
        b.textContent = t("math_fix_vat");
        frag.appendChild(b);
      }
      if (hasItems) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "math-fix-btn";
        b.dataset.mathAction = "sync_items";
        b.textContent = t("math_sync_items");
        frag.appendChild(b);
      }
      mathHelpers.appendChild(frag);
    }

    updateItemsSumFooter();
  }

  // Delegated math helper clicks (zero listener churn)
  mathHelpers.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-math-action]");
    if (!btn) return;
    const sub = parseFloat(inpSubtotal.value);
    const vat = parseFloat(inpVat.value);
    const tot = parseFloat(inpTotal.value);
    const act = btn.dataset.mathAction;
    if (act === "fix_sub" && Number.isFinite(tot) && Number.isFinite(vat)) {
      inpSubtotal.value = Math.max(0, tot - vat).toFixed(2);
      setDirty(true);
      updateLiveMathIndicator();
    } else if (act === "fix_vat" && Number.isFinite(tot) && Number.isFinite(sub)) {
      inpVat.value = Math.max(0, tot - sub).toFixed(2);
      setDirty(true);
      updateLiveMathIndicator();
    } else if (act === "sync_items") {
      syncTotalsFromItems();
    }
  });

  // O(1) active box highlighting without document-wide querySelectorAll scans (P1-2)
  function setActiveBox(key, scrollViewer = false) {
    if (key === activeKey && !scrollViewer) return;
    activeKey = key;

    prevActiveGroup?.classList.remove("is-active");
    prevActiveTarget?.classList.remove("is-bbox-linked");
    prevActiveGroup = null;
    prevActiveTarget = null;

    if (!key) return;
    const grp = svgEl.querySelector(`[data-field-key="${CSS.escape(key)}"]`);
    if (grp) {
      grp.classList.add("is-active");
      prevActiveGroup = grp;
      if (scrollViewer && viewerScroll) {
        grp.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      }
    }
    const target = FIELD_INPUT_IDS[key]
      ? document.getElementById(FIELD_INPUT_IDS[key])
      : itemsBody.querySelector(`tr[data-bbox-target="${CSS.escape(key)}"]`);
    if (target) {
      target.classList.add("is-bbox-linked");
      prevActiveTarget = target;
    }
  }

  function focusCorrespondingField(key) {
    setActiveBox(key, false);
    if (FIELD_INPUT_IDS[key]) {
      const input = document.getElementById(FIELD_INPUT_IDS[key]);
      input?.focus();
      input?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else if (key.startsWith("item_")) {
      const rowInput = itemsBody.querySelector(`tr[data-bbox-target="${CSS.escape(key)}"] input`);
      rowInput?.focus();
      rowInput?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  // Delegated SVG bounding-box interaction (P1-2)
  svgEl.addEventListener("click", (e) => {
    const g = e.target.closest(".bbox-group");
    if (g?.dataset.fieldKey) focusCorrespondingField(g.dataset.fieldKey);
  });
  svgEl.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const g = e.target.closest(".bbox-group");
    if (g?.dataset.fieldKey) {
      e.preventDefault();
      focusCorrespondingField(g.dataset.fieldKey);
    }
  });

  function renderBoundingBoxes(receipt) {
    svgEl.innerHTML = "";
    prevActiveGroup = null;
    if (!receipt || !showBoxes) return;

    const svgW = imgNaturalW > 0 ? imgNaturalW : 1000;
    const svgH = imgNaturalH > 0 ? imgNaturalH : 1000;
    svgEl.setAttribute("viewBox", `0 0 ${svgW} ${svgH}`);
    svgEl.classList.toggle("show-all-labels", showAllLabels);

    const sx = svgW / 1000;
    const sy = svgH / 1000;
    const fontSize = Math.max(12, Math.round(svgW * 0.018));
    const tagH = Math.round(fontSize * 1.55);

    const svgNS = "http://www.w3.org/2000/svg";
    const entries = [];

    Object.entries(receipt.field_bboxes || {}).forEach(([field, box]) => {
      if (!Array.isArray(box) || box.length !== 4) return;
      const conf = receipt.field_confidences?.[field] ?? receipt.min_confidence ?? 0;
      entries.push({ key: field, label: fieldDisplayLabel(field), bbox: box, conf: Number(conf) });
    });

    getItemRows().forEach((tr, visIdx) => {
      if (!tr.dataset.bboxJson) return;
      try {
        const box = JSON.parse(tr.dataset.bboxJson);
        if (!Array.isArray(box) || box.length !== 4) return;
        entries.push({
          key: tr.dataset.bboxTarget,
          label: `${t("field_item_prefix")} ${visIdx + 1}`,
          bbox: box,
          conf: Number(tr.dataset.itemConf ?? receipt.min_confidence ?? 0),
        });
      } catch {
        // ignore invalid bbox json
      }
    });

    const frag = document.createDocumentFragment();
    entries.forEach((entry) => {
      const [bx1, by1, bx2, by2] = entry.bbox;
      const x1 = bx1 * sx;
      const y1 = by1 * sy;
      const w = Math.max(6, (bx2 - bx1) * sx);
      const h = Math.max(6, (by2 - by1) * sy);
      const isLow = entry.conf < CONFIDENCE_THRESHOLD;

      const g = document.createElementNS(svgNS, "g");
      g.setAttribute("class", `bbox-group ${isLow ? "bbox-review" : "bbox-verified"}`);
      g.setAttribute("tabindex", "0");
      g.setAttribute("role", "button");
      g.setAttribute("aria-label", `${entry.label} ${Math.round(entry.conf * 100)}%`);
      g.dataset.fieldKey = entry.key;

      const rect = document.createElementNS(svgNS, "rect");
      rect.setAttribute("x", String(x1));
      rect.setAttribute("y", String(y1));
      rect.setAttribute("width", String(w));
      rect.setAttribute("height", String(h));
      rect.setAttribute("rx", "4");

      const tagText = `${entry.label} · ${Math.round(entry.conf * 100)}%`;
      const tagW = Math.min(svgW * 0.62, Math.max(fontSize * 5.8, tagText.length * fontSize * 0.62 + 14));
      const tagX = Math.max(0, Math.min(x1, svgW - tagW - 2));
      const tagY = y1 > tagH + 4 ? y1 - tagH - 2 : Math.min(svgH - tagH - 2, y1 + h + 3);

      const tagGroup = document.createElementNS(svgNS, "g");
      tagGroup.setAttribute("class", "bbox-tag-wrap");

      const tagBg = document.createElementNS(svgNS, "rect");
      tagBg.setAttribute("class", "bbox-tag-bg");
      tagBg.setAttribute("x", String(tagX));
      tagBg.setAttribute("y", String(tagY));
      tagBg.setAttribute("width", String(tagW));
      tagBg.setAttribute("height", String(tagH));
      tagBg.setAttribute("rx", "3");

      const labelEl = document.createElementNS(svgNS, "text");
      labelEl.setAttribute("class", "bbox-tag-text");
      labelEl.setAttribute("x", String(tagX + 6));
      labelEl.setAttribute("y", String(tagY + fontSize + 2));
      labelEl.setAttribute("font-size", String(fontSize));
      labelEl.textContent = tagText;

      tagGroup.appendChild(tagBg);
      tagGroup.appendChild(labelEl);
      g.appendChild(rect);
      g.appendChild(tagGroup);
      frag.appendChild(g);
    });

    svgEl.appendChild(frag);
    if (activeKey) setActiveBox(activeKey, false);
  }

  // Guarded decode + error handler prevent stuck skeleton or stale cross-receipt flash (P0-4)
  imgEl.addEventListener("load", async () => {
    const seqAtLoad = currentImgSeq;
    try {
      if (typeof imgEl.decode === "function") await imgEl.decode();
    } catch {
      // fallback if already decoded
    }
    if (seqAtLoad !== loadSeq || !currentReceipt) return;
    if (imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
      imgNaturalW = imgEl.naturalWidth;
      imgNaturalH = imgEl.naturalHeight;
      stageWrap.style.aspectRatio = `${imgNaturalW} / ${imgNaturalH}`;
    }
    imgSkeleton.hidden = true;
    stageWrap.hidden = false;
    requestAnimationFrame(() => stageWrap.classList.add("is-loaded"));
    renderBoundingBoxes(currentReceipt);
  });

  imgEl.addEventListener("error", () => {
    if (currentImgSeq !== loadSeq) return;
    imgSkeleton.hidden = true;
    stageWrap.hidden = false;
    stageWrap.classList.add("is-loaded");
  });

  function updateRowUnitHint(tr) {
    const q = parseFloat(tr.querySelector(".item-qty")?.value) || 1;
    const tVal = parseFloat(tr.querySelector(".item-total")?.value) || 0;
    const hint = tr.querySelector(".unit-hint");
    if (!hint) return;
    if (q !== 1 && q > 0 && tVal > 0) {
      hint.textContent = `@ ${(tVal / q).toFixed(2)}`;
      hint.hidden = false;
    } else {
      hint.hidden = true;
    }
  }

  function createItemRow(item = {}) {
    const tr = document.createElement("tr");
    tr.dataset.itemRow = "1";
    const rowId = nextRowKey++;
    tr.dataset.bboxTarget = `item_${rowId}`;
    tr.dataset.bboxJson = item.bbox ? JSON.stringify(item.bbox) : "";
    tr.dataset.itemConf = item.confidence !== undefined && item.confidence !== null ? String(item.confidence) : "1";

    const isLow = item.confidence !== undefined && item.confidence !== null && Number(item.confidence) < CONFIDENCE_THRESHOLD;
    if (isLow) tr.classList.add("row-low-confidence");

    tr.innerHTML = `
      <td><input type="text" class="tbl-input item-desc" value="" required /></td>
      <td class="col-num">
        <input type="number" step="0.001" min="0.001" class="tbl-input item-qty mono" value="1" />
        <span class="unit-hint mono" hidden></span>
      </td>
      <td class="col-vat">
        <select class="tbl-input item-vat">
          <option value="">—</option>
          ${KDV_TIERS.map((r) => `<option value="${r}">%${r}</option>`).join("")}
        </select>
      </td>
      <td class="col-num"><input type="number" step="0.01" min="0" class="tbl-input item-total mono" value="0.00" required /></td>
      <td class="col-act"><button type="button" class="icon-remove-btn" title="Remove">&times;</button></td>
    `;

    tr.querySelector(".item-desc").value = item.description || "";
    tr.querySelector(".item-qty").value = item.quantity ?? 1;
    if (item.vat_rate !== null && item.vat_rate !== undefined) {
      const sel = tr.querySelector(".item-vat");
      const val = String(Math.round(Number(item.vat_rate)));
      if (![...sel.options].some((o) => o.value === val)) {
        const extra = document.createElement("option");
        extra.value = val;
        extra.textContent = `%${val}`;
        sel.appendChild(extra);
      }
      sel.value = val;
    }
    tr.querySelector(".item-total").value =
      item.line_total !== null && item.line_total !== undefined ? Number(item.line_total).toFixed(2) : "0.00";
    updateRowUnitHint(tr);
    return tr;
  }

  // Delegated listeners on itemsBody (eliminates 1,000+ per-row closures at 100 items) (P1-2)
  itemsBody.addEventListener("input", (e) => {
    const tr = e.target.closest("tr[data-item-row='1']");
    if (!tr) return;
    setDirty(true);
    if (e.target.classList.contains("item-total") || e.target.classList.contains("item-qty")) {
      updateRowUnitHint(tr);
    }
    if (e.target.classList.contains("item-total")) {
      updateItemsSumFooter();
    }
  });

  itemsBody.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !e.target.classList.contains("item-total")) return;
    const tr = e.target.closest("tr[data-item-row='1']");
    const rows = getItemRows();
    if (tr && rows[rows.length - 1] === tr) {
      e.preventDefault();
      const added = createItemRow({ description: "", quantity: 1, line_total: 0, vat_rate: 10 });
      itemsBody.appendChild(added);
      updateEmptyItemsRow();
      setDirty(true);
      added.querySelector(".item-desc").focus();
    }
  });

  itemsBody.addEventListener("click", (e) => {
    const rm = e.target.closest(".icon-remove-btn");
    if (!rm) return;
    const tr = rm.closest("tr[data-item-row='1']");
    if (!tr) return;
    const targetKey = tr.dataset.bboxTarget;
    tr.remove();
    // O(1) single SVG box removal instead of wiping and rebuilding the full SVG overlay (P1-2)
    if (targetKey) {
      svgEl.querySelector(`[data-field-key="${CSS.escape(targetKey)}"]`)?.remove();
    }
    setDirty(true);
    updateEmptyItemsRow();
    updateItemsSumFooter();
  });

  itemsBody.addEventListener("mouseover", (e) => {
    const tr = e.target.closest("tr[data-item-row='1']");
    if (tr?.dataset.bboxTarget) setActiveBox(tr.dataset.bboxTarget, false);
  });

  itemsBody.addEventListener("focusin", (e) => {
    const tr = e.target.closest("tr[data-item-row='1']");
    if (tr?.dataset.bboxTarget) setActiveBox(tr.dataset.bboxTarget, true);
  });

  itemsBody.addEventListener(
    "wheel",
    (e) => {
      if (e.target.type === "number" && document.activeElement === e.target) e.preventDefault();
    },
    { passive: false }
  );

  Object.entries(FIELD_INPUT_IDS).forEach(([fieldKey, inputId]) => {
    const input = document.getElementById(inputId);
    if (!input) return;
    input.dataset.bboxTarget = fieldKey;
    input.addEventListener("focus", () => setActiveBox(fieldKey, true));
    input.addEventListener("mouseenter", () => setActiveBox(fieldKey, false));
    input.addEventListener("input", () => setDirty(true));
  });
  inpCategory.addEventListener("change", () => setDirty(true));

  [inpSubtotal, inpVat, inpTotal].forEach((el) => {
    el.addEventListener(
      "wheel",
      (e) => {
        if (document.activeElement === el) e.preventDefault();
      },
      { passive: false }
    );
    el.addEventListener("input", updateLiveMathIndicator);
  });

  function toggleBoxes() {
    showBoxes = !showBoxes;
    toggleBoxesBtn.classList.toggle("is-active", showBoxes);
    renderBoundingBoxes(currentReceipt);
  }
  toggleBoxesBtn.addEventListener("click", toggleBoxes);

  toggleLabelsBtn?.addEventListener("click", () => {
    showAllLabels = !showAllLabels;
    toggleLabelsBtn.classList.toggle("is-active", showAllLabels);
    svgEl.classList.toggle("show-all-labels", showAllLabels);
  });

  rawFileBtn.addEventListener("click", async () => {
    if (!currentReceipt) return;
    try {
      const resp = await authFetch(`/api/v1/receipts/${currentReceipt.id}/original`);
      if (!resp.ok) throw new Error(`Download failed (HTTP ${resp.status}).`);
      const cd = resp.headers.get("Content-Disposition") || "";
      const match = cd.match(/filename="?([^"]+)"?/i);
      const mime = resp.headers.get("Content-Type") || "";
      const fallbackExt = mime.includes("pdf") ? ".pdf" : mime.includes("png") ? ".png" : ".jpg";
      const filename = match ? match[1] : `receipt-${currentReceipt.id.slice(0, 8)}${fallbackExt}`;

      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  addItemBtn.addEventListener("click", () => {
    const row = createItemRow({ description: "", quantity: 1, line_total: 0, vat_rate: 10 });
    itemsBody.appendChild(row);
    updateEmptyItemsRow();
    setDirty(true);
    row.querySelector(".item-desc").focus();
  });

  saveNextBtn?.addEventListener("click", () => {
    advanceAfterSave = true;
    formEl.requestSubmit();
  });

  formEl.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!currentReceipt) return;

    const shouldAdvance = advanceAfterSave;
    advanceAfterSave = false;
    saveFeedback.hidden = true;
    saveBtn.disabled = true;
    if (saveNextBtn) saveNextBtn.disabled = true;
    saveBtn.textContent = t("form_saving");

    const items = getItemRows().map((tr) => {
      const desc = tr.querySelector(".item-desc").value.trim();
      const qty = parseFloat(tr.querySelector(".item-qty").value) || 1;
      const vatStr = tr.querySelector(".item-vat").value;
      const total = parseFloat(tr.querySelector(".item-total").value) || 0;
      let bbox = null;
      if (tr.dataset.bboxJson) {
        try {
          bbox = JSON.parse(tr.dataset.bboxJson);
        } catch {
          bbox = null;
        }
      }
      return {
        description: desc,
        quantity: qty,
        unit_price: Number((total / qty).toFixed(2)),
        line_total: Number(total.toFixed(2)),
        vat_rate: vatStr !== "" ? parseFloat(vatStr) : null,
        bbox,
        confidence: 1.0,
      };
    });

    const payload = {
      merchant_name: inpMerchant.value.trim() || null,
      category: inpCategory.value || "Other",
      receipt_date: inpDate.value ? `${inpDate.value}:00` : null,
      subtotal: inpSubtotal.value !== "" ? parseFloat(inpSubtotal.value) : null,
      vat_total: inpVat.value !== "" ? parseFloat(inpVat.value) : null,
      grand_total: inpTotal.value !== "" ? parseFloat(inpTotal.value) : null,
      mark_verified: true,
      items,
    };

    try {
      const resp = await authFetch(`/api/v1/receipts/${currentReceipt.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const updated = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(formatErrorDetail(updated, "Failed to save receipt changes."));
      }
      setDirty(false);
      await loadReceiptDetail(updated);
      showToast(
        updated.status === "VERIFIED" ? t("toast_saved_verified") : t("toast_saved_review"),
        updated.status === "VERIFIED" ? "success" : "warning"
      );
      if (typeof onSaved === "function") await onSaved(updated);
      if (shouldAdvance && typeof onRequestNextReview === "function") {
        await onRequestNextReview(updated.id);
      }
    } catch (err) {
      saveFeedback.hidden = false;
      saveFeedback.className = "inline-alert alert-error";
      saveFeedback.textContent = err.message;
      saveFeedback.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } finally {
      saveBtn.disabled = false;
      if (saveNextBtn) saveNextBtn.disabled = false;
      saveBtn.textContent = t("form_save_verify");
    }
  });

  deleteBtn.addEventListener("click", async () => {
    if (!currentReceipt) return;
    const confirmed = await confirmDialog({
      title: t("confirm_delete_title"),
      message: `${currentReceipt.merchant_name || t("list_untitled")} — ${t("confirm_delete_body")}`,
      confirmLabel: t("form_delete"),
      danger: true,
    });
    if (!confirmed) return;

    try {
      const resp = await authFetch(`/api/v1/receipts/${currentReceipt.id}`, { method: "DELETE" });
      if (!resp.ok) throw new Error("Could not delete receipt.");
      const deletedId = currentReceipt.id;
      setDirty(false);
      clear();
      showToast(t("toast_deleted"), "success");
      if (typeof onDeleted === "function") onDeleted(deletedId);
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  function renderStatusHeader(receipt) {
    if (!receipt) return;
    const isVerified = receipt.status === "VERIFIED";
    const confPct = Math.round((receipt.min_confidence || 0) * 100);
    statusPill.className = `status-pill ${isVerified ? "status-verified" : "status-review"}`;
    statusPill.textContent = isVerified
      ? `${t("list_status_verified")} · ${confPct}% ${t("status_confidence_suffix")}`
      : `${t("list_status_review")} · ${confPct}% ${t("status_confidence_suffix")}`;
    if (saveNextBtn) saveNextBtn.hidden = isVerified;
  }

  async function loadReceiptDetail(receipt) {
    const seq = ++loadSeq;
    const isSameImage = currentBlobReceiptId === receipt.id && Boolean(currentBlobUrl);

    currentReceipt = receipt;
    setActiveBox(null, false);
    nextRowKey = 0;
    setDirty(false);
    if (!isSameImage) {
      imgNaturalW = Number(receipt.preprocessing?.width) || 1000;
      imgNaturalH = Number(receipt.preprocessing?.height) || 1000;
      stageWrap.style.aspectRatio = `${imgNaturalW} / ${imgNaturalH}`;
      applyZoom(0);
      if (viewerScroll) viewerScroll.scrollTop = 0;
    }

    saveFeedback.hidden = true;
    emptyState.hidden = true;
    activeState.hidden = false;

    renderStatusHeader(receipt);
    if (rawFileBtn) {
      const fullHash = String(receipt.file_hash || "");
      rawFileBtn.dataset.sha256 = fullHash;
      rawFileBtn.title = fullHash ? `${t("inspector_raw_file")} · SHA-256: ${fullHash}` : t("inspector_raw_file");
    }

    reasonsList.innerHTML = "";
    if (receipt.verification_reasons && receipt.verification_reasons.length > 0) {
      reasonsList.hidden = false;
      const frag = document.createDocumentFragment();
      receipt.verification_reasons.forEach((reason) => {
        const li = document.createElement("li");
        li.textContent = reason;
        frag.appendChild(li);
      });
      reasonsList.appendChild(frag);
    } else {
      reasonsList.hidden = true;
    }

    inpMerchant.value = receipt.merchant_name || "";
    inpCategory.value = RECEIPT_CATEGORIES.includes(receipt.category) ? receipt.category : "Other";
    inpDate.value = toDatetimeLocal(receipt.receipt_date);
    inpSubtotal.value = receipt.subtotal !== null && receipt.subtotal !== undefined ? Number(receipt.subtotal).toFixed(2) : "";
    inpVat.value = receipt.vat_total !== null && receipt.vat_total !== undefined ? Number(receipt.vat_total).toFixed(2) : "";
    inpTotal.value = receipt.grand_total !== null && receipt.grand_total !== undefined ? Number(receipt.grand_total).toFixed(2) : "";

    Object.entries(FIELD_INPUT_IDS).forEach(([fieldKey, inputId]) => {
      const input = document.getElementById(inputId);
      const conf = receipt.field_confidences?.[fieldKey];
      const low = conf !== undefined && conf < CONFIDENCE_THRESHOLD;
      input?.classList.toggle("input-low-confidence", low);
    });

    itemsBody.innerHTML = "";
    const rowsFrag = document.createDocumentFragment();
    (receipt.items || []).forEach((it) => {
      rowsFrag.appendChild(createItemRow(it));
    });
    itemsBody.appendChild(rowsFrag);
    updateEmptyItemsRow();
    updateLiveMathIndicator();

    // Skip image revocation & re-download when saving edits on the same receipt (P1-4)
    if (isSameImage) {
      renderBoundingBoxes(receipt);
      return;
    }

    revokeBlob();
    stageWrap.classList.remove("is-loaded");
    stageWrap.hidden = true;
    imgSkeleton.hidden = false;
    svgEl.innerHTML = "";
    imgEl.removeAttribute("src");
    try {
      const url = await fetchAuthorizedBlobUrl(`/api/v1/receipts/${receipt.id}/image`);
      if (seq !== loadSeq) {
        URL.revokeObjectURL(url);
        return;
      }
      currentBlobUrl = url;
      currentBlobReceiptId = receipt.id;
      currentImgSeq = seq;
      imgEl.src = currentBlobUrl;
    } catch (err) {
      if (seq === loadSeq) {
        imgSkeleton.hidden = true;
        stageWrap.hidden = false;
        stageWrap.classList.add("is-loaded");
        imgEl.alt = err.message;
      }
    }
  }

  async function openById(receiptId) {
    const resp = await authFetch(`/api/v1/receipts/${receiptId}`);
    if (!resp.ok) throw new Error("Failed to load receipt details.");
    const detail = await resp.json();
    await loadReceiptDetail(detail);
    return detail;
  }

  function clear() {
    ++loadSeq; // Invalidates any in-flight image blob fetch (P1-1)
    currentReceipt = null;
    setActiveBox(null, false);
    setDirty(false);
    revokeBlob();
    imgEl.removeAttribute("src");
    svgEl.innerHTML = "";
    activeState.hidden = true;
    emptyState.hidden = false;
  }

  function refreshTranslations() {
    populateCategoryOptions();
    if (!currentReceipt) return;
    renderStatusHeader(currentReceipt);
    updateLiveMathIndicator();
    updateEmptyItemsRow();
    renderBoundingBoxes(currentReceipt);
  }

  return {
    openById,
    loadReceiptDetail,
    refreshTranslations,
    toggleBoxes,
    clearActiveBox: () => setActiveBox(null, false),
    submitForm: () => {
      if (currentReceipt) formEl.requestSubmit();
    },
    isDirty: () => isDirty,
    clear,
    getCurrentId: () => currentReceipt?.id || null,
  };
}
