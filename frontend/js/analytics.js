/**
 * FişAnalytics — Layer 1 Spending & KDV Analytics Dashboard + CSV/JSON Exports (FR-1.3)
 * High-load hardened: AbortController + sequence guard, DocumentFragment batching,
 * 150ms anti-flicker loading delay, CSP-safe bars, and clean cross-user reset().
 */

import { authFetch } from "./auth-client.js";
import { RECEIPT_CATEGORIES } from "./config.js";
import { formatTRY, t, translateCategory } from "./i18n.js";
import { escapeHtml, showToast } from "./toast.js";

function isoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function createAnalyticsDashboard({ onCategoryFilter }) {
  const panelEl = document.querySelector('[data-view-panel="analytics"]');
  const fromEl = document.getElementById("analyticsFrom");
  const toEl = document.getElementById("analyticsTo");
  const catEl = document.getElementById("analyticsCategory");
  const presetBar = document.getElementById("analyticsPresets");
  const applyBtn = document.getElementById("analyticsApplyBtn");
  const resetBtn = document.getElementById("analyticsResetBtn");
  const csvBtn = document.getElementById("exportCsvBtn");
  const jsonBtn = document.getElementById("exportJsonBtn");
  const errorBox = document.getElementById("analyticsErrorBox");

  const kpiSpent = document.getElementById("kpiTotalSpent");
  const kpiVat = document.getElementById("kpiTotalVat");
  const kpiCount = document.getElementById("kpiReceiptCount");
  const kpiSubCount = document.getElementById("kpiReceiptSub");
  const kpiAvg = document.getElementById("kpiAvgReceipt");

  const categoryBarsEl = document.getElementById("categoryBarsContainer");
  const vatCardsEl = document.getElementById("vatBreakdownContainer");
  const monthlyTableBody = document.getElementById("monthlyTableBody");
  const monthlyTableFoot = document.getElementById("monthlyTableFoot");

  let lastData = null;
  let reqSeq = 0;
  let activeAbort = null;
  let dimTimer = null;

  function populateCategoryFilter() {
    const prev = catEl.value;
    catEl.innerHTML = `<option value="">${escapeHtml(t("filter_all_categories"))}</option>`;
    const frag = document.createDocumentFragment();
    RECEIPT_CATEGORIES.forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = translateCategory(cat);
      frag.appendChild(opt);
    });
    catEl.appendChild(frag);
    if (prev) catEl.value = prev;
  }
  populateCategoryFilter();

  function buildParams(extra = {}) {
    const params = new URLSearchParams();
    if (fromEl.value) params.set("date_from", fromEl.value);
    if (toEl.value) params.set("date_to", toEl.value);
    if (catEl.value) params.set("category", catEl.value);
    Object.entries(extra).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
    });
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  }

  function setLoading(loading) {
    if (dimTimer) {
      clearTimeout(dimTimer);
      dimTimer = null;
    }
    if (loading) {
      dimTimer = setTimeout(() => panelEl?.classList.add("is-loading"), 150);
    } else {
      panelEl?.classList.remove("is-loading");
    }
  }

  function clearDisplays() {
    kpiSpent.textContent = "—";
    kpiVat.textContent = "—";
    kpiCount.textContent = "0";
    kpiSubCount.textContent = "";
    kpiAvg.textContent = "—";
    categoryBarsEl.innerHTML = "";
    vatCardsEl.innerHTML = "";
    monthlyTableBody.innerHTML = "";
    monthlyTableFoot.innerHTML = "";
  }

  function showError(message) {
    if (!lastData) clearDisplays();
    errorBox.hidden = false;
    errorBox.innerHTML = "";
    const span = document.createElement("span");
    span.textContent = message;
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "btn btn-sm btn-outline";
    retry.textContent = t("filter_retry");
    retry.addEventListener("click", () => refresh());
    errorBox.appendChild(span);
    errorBox.appendChild(retry);
  }

  function renderLazySkeletons() {
    if (lastData) return;
    [kpiSpent, kpiVat, kpiCount, kpiAvg].forEach((el) => {
      el.innerHTML = `<span class="skel skel-kpi"></span>`;
    });
    kpiSubCount.innerHTML = `<span class="skel skel-line-sm"></span>`;
    categoryBarsEl.innerHTML = Array.from({ length: 4 })
      .map(
        () => `
        <div class="skel-bar-item">
          <div class="skel skel-line-md"></div>
          <div class="skel skel-track"></div>
        </div>`
      )
      .join("");
    vatCardsEl.innerHTML = Array.from({ length: 3 })
      .map(() => `<div class="skel skel-tier"></div>`)
      .join("");
    monthlyTableBody.innerHTML = Array.from({ length: 3 })
      .map(
        () => `
        <tr>
          <td><span class="skel skel-cell"></span></td>
          <td><span class="skel skel-cell"></span></td>
          <td class="col-num"><span class="skel skel-cell-sm"></span></td>
          <td class="col-num"><span class="skel skel-cell-sm"></span></td>
          <td class="col-num"><span class="skel skel-cell-sm"></span></td>
          <td class="col-num"><span class="skel skel-cell-sm"></span></td>
        </tr>`
      )
      .join("");
    monthlyTableFoot.innerHTML = "";
  }

  async function refresh() {
    if (activeAbort) activeAbort.abort();
    activeAbort = new AbortController();
    const { signal } = activeAbort;
    const seq = ++reqSeq;

    errorBox.hidden = true;
    renderLazySkeletons();
    setLoading(true);
    try {
      const baseQs = buildParams();
      const monthQs = buildParams({ group_by_month: "true" });

      const [ovResp, catResp, vatResp, monthResp] = await Promise.all([
        authFetch(`/api/v1/analytics/overview${baseQs}`, { signal }),
        authFetch(`/api/v1/analytics/categories${baseQs}`, { signal }),
        authFetch(`/api/v1/analytics/vat${baseQs}`, { signal }),
        authFetch(`/api/v1/analytics/categories${monthQs}`, { signal }),
      ]);

      if (seq !== reqSeq) return;
      if (!ovResp.ok || !catResp.ok || !vatResp.ok || !monthResp.ok) {
        throw new Error("Could not load spending and KDV analytics.");
      }

      const [overview, categories, vatRows, monthlyRows] = await Promise.all([
        ovResp.json(),
        catResp.json(),
        vatResp.json(),
        monthResp.json(),
      ]);

      if (seq !== reqSeq) return;
      lastData = { overview, categories, vatRows, monthlyRows };
      rerender();
    } catch (err) {
      if (err?.name === "AbortError" || seq !== reqSeq) return;
      showError(err.message || "Analytics service temporarily unreachable.");
    } finally {
      if (seq === reqSeq) setLoading(false);
    }
  }

  function rerender() {
    populateCategoryFilter();
    if (!lastData) return;
    renderOverview(lastData.overview);
    renderCategoryBars(lastData.categories);
    renderVatBreakdown(lastData.vatRows);
    renderMonthlyTable(lastData.monthlyRows);
  }

  function renderOverview(ov) {
    kpiSpent.textContent = formatTRY(ov.total_spent);
    kpiVat.textContent = formatTRY(ov.total_vat);
    kpiCount.textContent = String(ov.receipt_count);
    kpiSubCount.textContent = `${ov.verified_count} ${t("lbl_verified_short")} · ${ov.needs_review_count} ${t("lbl_review_short")}`;
    kpiAvg.textContent = formatTRY(ov.average_receipt);
  }

  function renderCategoryBars(rows) {
    categoryBarsEl.innerHTML = "";
    if (!rows.length) {
      categoryBarsEl.innerHTML = `<p class="empty-muted">${escapeHtml(t("no_analytics_data"))}</p>`;
      return;
    }

    const totalSum = rows.reduce((acc, r) => acc + Number(r.grand_total_sum || 0), 0) || 1;
    const maxVal = Math.max(...rows.map((r) => Number(r.grand_total_sum || 0)), 1);
    const frag = document.createDocumentFragment();

    rows.forEach((row) => {
      const sharePct = Math.round((Number(row.grand_total_sum) / totalSum) * 100);
      const widthPct = Math.max(4, Math.round((Number(row.grand_total_sum) / maxVal) * 100));

      const item = document.createElement("button");
      item.type = "button";
      item.className = "cat-bar-row";
      item.dataset.category = row.category;

      const head = document.createElement("div");
      head.className = "cat-bar-head";

      const nameSpan = document.createElement("span");
      nameSpan.className = "cat-bar-name";
      nameSpan.textContent = translateCategory(row.category);

      const metaSpan = document.createElement("span");
      metaSpan.className = "cat-bar-meta";
      metaSpan.innerHTML = `${row.receipt_count} · ${sharePct}% · <strong>${escapeHtml(formatTRY(row.grand_total_sum))}</strong> <span class="drill-arrow" aria-hidden="true">→</span>`;

      head.appendChild(nameSpan);
      head.appendChild(metaSpan);

      const track = document.createElement("div");
      track.className = "cat-bar-track";
      const fill = document.createElement("div");
      fill.className = "cat-bar-fill";
      fill.style.width = `${widthPct}%`;
      track.appendChild(fill);

      item.appendChild(head);
      item.appendChild(track);
      frag.appendChild(item);
    });
    categoryBarsEl.appendChild(frag);
  }

  categoryBarsEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".cat-bar-row");
    if (btn && typeof onCategoryFilter === "function") {
      onCategoryFilter(btn.dataset.category);
    }
  });

  function renderVatBreakdown(rows) {
    vatCardsEl.innerHTML = "";
    if (!rows.length) {
      vatCardsEl.innerHTML = `<p class="empty-muted">${escapeHtml(t("no_analytics_data"))}</p>`;
      return;
    }

    const frag = document.createDocumentFragment();
    rows.forEach((row) => {
      const rateVal = Number(row.vat_rate);
      const rateLabel = rateVal < 0 ? t("lbl_vat_unspecified") : `KDV %${rateVal}`;
      const card = document.createElement("div");
      card.className = "vat-tier-row";
      card.innerHTML = `
        <div>
          <span class="vat-rate-badge">${escapeHtml(rateLabel)}</span>
          <span class="vat-tier-count">${row.entry_count} ${escapeHtml(t("lbl_entries"))}</span>
        </div>
        <div class="vat-tier-nums">
          <span class="vat-tax-val">${escapeHtml(formatTRY(row.vat_total))}</span>
          <span class="vat-gross-val">${escapeHtml(t("lbl_gross"))} ${escapeHtml(formatTRY(row.grand_total))}</span>
        </div>
      `;
      frag.appendChild(card);
    });
    vatCardsEl.appendChild(frag);
  }

  function renderMonthlyTable(rows) {
    monthlyTableBody.innerHTML = "";
    monthlyTableFoot.innerHTML = "";
    if (!rows.length) {
      monthlyTableBody.innerHTML = `<tr><td colspan="6" class="empty-muted">${escapeHtml(t("no_analytics_data"))}</td></tr>`;
      return;
    }

    let totCount = 0;
    let totSub = 0;
    let totVat = 0;
    let totGrand = 0;
    const frag = document.createDocumentFragment();

    rows.forEach((row) => {
      totCount += Number(row.receipt_count || 0);
      totSub += Number(row.subtotal_sum || 0);
      totVat += Number(row.vat_total_sum || 0);
      totGrand += Number(row.grand_total_sum || 0);

      const tr = document.createElement("tr");
      const monthLabel = row.month ? String(row.month).slice(0, 7) : "—";
      tr.innerHTML = `
        <td class="mono">${escapeHtml(monthLabel)}</td>
        <td><strong>${escapeHtml(translateCategory(row.category))}</strong></td>
        <td class="col-num mono">${row.receipt_count}</td>
        <td class="col-num mono">${escapeHtml(formatTRY(row.subtotal_sum))}</td>
        <td class="col-num mono">${escapeHtml(formatTRY(row.vat_total_sum))}</td>
        <td class="col-num mono"><strong>${escapeHtml(formatTRY(row.grand_total_sum))}</strong></td>
      `;
      frag.appendChild(tr);
    });
    monthlyTableBody.appendChild(frag);

    monthlyTableFoot.innerHTML = `
      <tr class="totals-row">
        <td colspan="2"><strong>${escapeHtml(t("col_totals_label"))}</strong></td>
        <td class="col-num mono"><strong>${totCount}</strong></td>
        <td class="col-num mono"><strong>${escapeHtml(formatTRY(totSub))}</strong></td>
        <td class="col-num mono"><strong>${escapeHtml(formatTRY(totVat))}</strong></td>
        <td class="col-num mono"><strong>${escapeHtml(formatTRY(totGrand))}</strong></td>
      </tr>
    `;
  }

  function setPresetActive(name) {
    presetBar?.querySelectorAll("[data-preset]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.preset === name);
    });
  }

  presetBar?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-preset]");
    if (!btn) return;
    const preset = btn.dataset.preset;
    const now = new Date();
    setPresetActive(preset);

    if (preset === "this_month") {
      fromEl.value = isoDate(new Date(now.getFullYear(), now.getMonth(), 1));
      toEl.value = isoDate(now);
    } else if (preset === "last_month") {
      fromEl.value = isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1));
      toEl.value = isoDate(new Date(now.getFullYear(), now.getMonth(), 0));
    } else if (preset === "90_days") {
      const start = new Date(now);
      start.setDate(start.getDate() - 90);
      fromEl.value = isoDate(start);
      toEl.value = isoDate(now);
    } else {
      fromEl.value = "";
      toEl.value = "";
    }
    refresh();
  });

  catEl.addEventListener("change", () => refresh());

  async function downloadExport(format, btnEl) {
    const origText = btnEl.textContent;
    btnEl.disabled = true;
    btnEl.textContent = t("exporting");
    try {
      const qs = buildParams({ format });
      const resp = await authFetch(`/api/v1/analytics/export${qs}`);
      if (!resp.ok) throw new Error(`Export failed (HTTP ${resp.status}).`);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const suffix = fromEl.value || toEl.value ? `-${fromEl.value || "start"}_${toEl.value || "now"}` : "";
      a.download = `fisanalytics${suffix}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btnEl.disabled = false;
      btnEl.textContent = origText;
    }
  }

  applyBtn.addEventListener("click", () => {
    setPresetActive("");
    refresh();
  });
  resetBtn.addEventListener("click", () => {
    fromEl.value = "";
    toEl.value = "";
    catEl.value = "";
    setPresetActive("all");
    refresh();
  });
  csvBtn.addEventListener("click", () => downloadExport("csv", csvBtn));
  jsonBtn.addEventListener("click", () => downloadExport("json", jsonBtn));

  function reset() {
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    reqSeq++;
    lastData = null;
    setLoading(false);
    errorBox.hidden = true;
    fromEl.value = "";
    toEl.value = "";
    catEl.value = "";
    setPresetActive("all");
    clearDisplays();
  }

  return { refresh, rerender, reset };
}
