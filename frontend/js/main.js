/**
 * FişAnalytics — Layer 1 Application Controller
 *
 * Implements:
 *  - Preview-style circular medallion boot synchronization with explicit font preload
 *  - 60fps GPU-composited Extended Receipt Logo transition after first-time registration -> Sign In
 *  - Dynamic ES-module lazy loading (`import(...)`) with error-recovery retry
 *  - High-load Receipt Queue: single delegated click listener, O(1) selection swap,
 *    200ms debounced search, DocumentFragment rendering, fetch-storm-free lazy pagination,
 *    and in-place Save/Delete cache updates (zero skeleton flicker)
 *  - Smart timeout-driven 2-minute inactivity warning banner (zero constant 1s background polling)
 */

import {
  authFetch,
  getCurrentUser,
  getSecondsUntilInactivityExpiry,
  isAuthenticated,
  login,
  logout,
  logoutAllDevices,
  refreshSession,
  register,
  setSessionExpiredHandler,
} from "./auth-client.js";
import { applyStaticTranslations, formatTRY, setLang, t, translateCategory } from "./i18n.js?v=20261214b";
import { finishInitialSync, initLazyReveal, trackSync } from "./sync-loader.js";
import { confirmDialog, escapeHtml, showToast } from "./toast.js";

const PAGE_SIZE = 20;

const authGate = document.getElementById("authGate");
const appShell = document.getElementById("appShell");

const authAlert = document.getElementById("authAlert");
const tabSignin = document.getElementById("tabSignin");
const tabRegister = document.getElementById("tabRegister");
const fullNameGroup = document.getElementById("fullNameGroup");
const authForm = document.getElementById("authForm");
const authFullName = document.getElementById("authFullName");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const togglePwBtn = document.getElementById("togglePasswordBtn");
const authSubmitBtn = document.getElementById("authSubmitBtn");
const authSubmitLabel = document.getElementById("authSubmitLabel");
const authHeading = document.getElementById("authHeading");
const forgotPwWrap = document.getElementById("forgotPwWrap");
const forgotPwBtn = document.getElementById("forgotPwBtn");
const forgotPwInfo = document.getElementById("forgotPwInfo");

const userBadge = document.getElementById("headerUserName");
const signOutBtn = document.getElementById("signOutBtn");
const revokeAllBtn = document.getElementById("revokeAllBtn");

const sessionBanner = document.getElementById("sessionWarningBanner");
const sessionCountdown = document.getElementById("sessionCountdownText");
const staySignedInBtn = document.getElementById("staySignedInBtn");

const searchInput = document.getElementById("receiptSearch");
const clearSearchBtn = document.getElementById("clearSearchBtn");
const statusTabsEl = document.getElementById("statusFilterTabs");
const activeCatChipWrap = document.getElementById("activeCategoryChipWrap");
const activeCatChipLabel = document.getElementById("activeCategoryChipLabel");
const clearCatChipBtn = document.getElementById("clearCategoryChipBtn");
const receiptListEl = document.getElementById("receiptList");

let authMode = "signin";
let receiptCache = [];
let hasMoreReceipts = true;
let isFetchingPage = false;
let nextOffset = 0;

let activeView = "workspace";
let statusFilter = "";
let categoryChipFilter = "";
let optimisticSelectedId = null;
let openSeq = 0;
let searchDebounceId = null;

// Lazily instantiated feature modules
let inspector = null;
let analytics = null;
let orgManager = null;
let uploadCtrl = null;
let workspaceInitPromise = null;
let workspacePrefetched = false;
let analyticsInitPromise = null;
let listObserver = null;
let sessionTimeoutId = null;
let sessionCountdownId = null;

function showAuthAlert(type, message) {
  if (!message) {
    authAlert.hidden = true;
    return;
  }
  authAlert.hidden = false;
  authAlert.className = `inline-alert alert-${type}`;
  authAlert.textContent = message;
}

function setAuthSubmitLabel(text) {
  if (authSubmitLabel) {
    authSubmitLabel.textContent = text;
  } else if (authSubmitBtn) {
    authSubmitBtn.textContent = text;
  }
}

function setAuthMode(mode) {
  authMode = mode;
  const isReg = mode === "register";
  tabSignin.classList.toggle("is-active", !isReg);
  tabRegister.classList.toggle("is-active", isReg);
  if (authHeading) {
    authHeading.textContent = isReg ? t("auth_tab_register") : t("auth_tab_signin");
  }
  fullNameGroup.hidden = !isReg;
  authFullName.required = isReg;
  if (forgotPwWrap) forgotPwWrap.hidden = isReg;
  if (forgotPwInfo && isReg) {
    forgotPwInfo.hidden = true;
    forgotPwBtn?.setAttribute("aria-expanded", "false");
  }
  authPassword.setAttribute("autocomplete", isReg ? "new-password" : "current-password");
  setAuthSubmitLabel(isReg ? t("auth_register_btn") : t("auth_signin_btn"));
  showAuthAlert(null, "");
}

/**
 * 60fps GPU-composited "Extended Receipt Logo" animation played right after
 * first-time registration before smoothly handing off into the Sign-In screen.
 */
function playRegistrationReceiptTransition() {
  const overlay = document.getElementById("regReceiptOverlay");
  if (!overlay) return Promise.resolve();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const maxWait = reduced ? 480 : 1480;

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      overlay.removeEventListener("animationend", onEnd);
      overlay.classList.remove("is-playing");
      overlay.hidden = true;
      resolve();
    };
    const onEnd = (e) => {
      if (e.target === overlay) finish();
    };
    const timer = setTimeout(finish, maxWait);
    overlay.hidden = false;
    overlay.addEventListener("animationend", onEnd);
    requestAnimationFrame(() => overlay.classList.add("is-playing"));
  });
}

function enrichReceiptSearchIndex(rec) {
  rec._searchHay = `${rec.merchant_name || ""} ${rec.category || ""} ${translateCategory(rec.category)}`.toLowerCase();
  return rec;
}

/**
 * Dynamically lazy-loads Workspace ES modules ONLY after authentication succeeds.
 * Resets promise on rejection so transient chunk failures can cleanly recover (P1-6).
 */
async function ensureWorkspaceModules() {
  if (inspector && orgManager && uploadCtrl) return;
  if (!workspaceInitPromise) {
    workspaceInitPromise = trackSync(async () => {
      const [orgMod, inspMod, upMod] = await Promise.all([
        import("./organization.js?v=20261213i"),
        import("./inspector.js?v=20261214c"),
        import("./upload.js?v=20261214a"),
      ]);

      orgManager = orgMod.createOrganizationManager({
        onOpenProfileView: () => showView("organization"),
      });

      inspector = inspMod.createInspector({
        // In-place cache update preserves scroll position & eliminates skeleton flash (P1-4)
        onSaved: async (updated) => {
          const idx = receiptCache.findIndex((r) => r.id === updated.id);
          if (idx >= 0) {
            receiptCache[idx] = enrichReceiptSearchIndex({ ...receiptCache[idx], ...updated });
          } else {
            receiptCache.unshift(enrichReceiptSearchIndex({ ...updated }));
          }
          renderReceiptList();
        },
        onDeleted: async (deletedId) => {
          receiptCache = receiptCache.filter((r) => r.id !== deletedId);
          nextOffset = Math.max(0, nextOffset - 1);
          renderReceiptList();
          const remaining = getFilteredReceipts();
          if (remaining.length > 0) {
            await selectReceipt(remaining[0].id);
          }
        },
        onRequestNextReview: async (justSavedId) => {
          const nextReview = receiptCache.find((r) => r.status === "NEEDS_REVIEW" && r.id !== justSavedId);
          if (nextReview) await selectReceipt(nextReview.id);
        },
      });

      uploadCtrl = upMod.initUpload({
        onUploaded: async (detail) => {
          receiptCache = receiptCache.filter((r) => r.id !== detail.id);
          receiptCache.unshift(enrichReceiptSearchIndex({ ...detail }));
          nextOffset++;
          await inspector.loadReceiptDetail(detail);
          renderReceiptList();
        },
        onOpenExisting: async (existingId) => {
          await selectReceipt(existingId);
        },
        isWorkspaceActive: () => !appShell.hidden && activeView === "workspace" && !orgManager?.isModalOpen(),
      });
    }).catch((err) => {
      workspaceInitPromise = null;
      throw err;
    });
  }
  await workspaceInitPromise;
}

/**
 * Dynamically lazy-loads Analytics ES module ONLY when user first opens the Analytics tab.
 */
async function ensureAnalyticsModule() {
  if (analytics) return analytics;
  if (!analyticsInitPromise) {
    analyticsInitPromise = trackSync(async () => {
      const mod = await import("./analytics.js");
      analytics = mod.createAnalyticsDashboard({
        onCategoryFilter: async (cat) => {
          categoryChipFilter = cat;
          await showView("workspace");
          renderReceiptList();
        },
      });
      return analytics;
    }).catch((err) => {
      analyticsInitPromise = null;
      throw err;
    });
  }
  return analyticsInitPromise;
}

async function guardUnsavedChanges() {
  if (!inspector?.isDirty()) return true;
  return confirmDialog({
    title: t("confirm_unsaved_title"),
    message: t("confirm_unsaved_body"),
    confirmLabel: t("btn_confirm"),
    danger: false,
  });
}

async function showView(viewName) {
  if (viewName !== activeView && activeView === "workspace") {
    const ok = await guardUnsavedChanges();
    if (!ok) return;
  }
  activeView = viewName;
  document.querySelectorAll("[data-view-panel]").forEach((panel) => {
    panel.hidden = panel.getAttribute("data-view-panel") !== viewName;
  });
  document.querySelectorAll("[data-nav-view]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-nav-view") === viewName);
  });

  if (viewName === "analytics") {
    const dash = await ensureAnalyticsModule();
    dash.refresh();
  }
}

function getFilteredReceipts() {
  const query = (searchInput.value || "").trim().toLowerCase();
  return receiptCache.filter((r) => {
    if (statusFilter && r.status !== statusFilter) return false;
    if (categoryChipFilter && (r.category || "") !== categoryChipFilter) return false;
    if (query) {
      const hay = r._searchHay || "";
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

function updateStatusTabCounts() {
  const total = receiptCache.length;
  const reviewCnt = receiptCache.filter((r) => r.status === "NEEDS_REVIEW").length;
  const verCnt = receiptCache.filter((r) => r.status === "VERIFIED").length;
  const plus = hasMoreReceipts ? "+" : "";

  const map = {
    "": `${t("list_all_short")} (${total}${plus})`,
    NEEDS_REVIEW: `${t("list_review_short")} (${reviewCnt})`,
    VERIFIED: `${t("list_status_verified")} (${verCnt})`,
  };
  statusTabsEl.querySelectorAll("[data-status-tab]").forEach((btn) => {
    const val = btn.dataset.statusTab;
    btn.textContent = map[val] || val;
    btn.classList.toggle("is-active", val === statusFilter);
  });
}

function renderCategoryChip() {
  if (categoryChipFilter) {
    activeCatChipWrap.hidden = false;
    activeCatChipLabel.textContent = `${t("form_category")}: ${translateCategory(categoryChipFilter)}`;
  } else {
    activeCatChipWrap.hidden = true;
  }
}

function createSkeletonRowsHtml(count = 4) {
  return Array.from({ length: count })
    .map(
      () => `
      <div class="skel-receipt-row" aria-hidden="true">
        <div class="skel-row-top">
          <span class="skel skel-merchant"></span>
          <span class="skel skel-amount"></span>
        </div>
        <div class="skel-row-bot">
          <span class="skel skel-meta"></span>
          <span class="skel skel-pill"></span>
        </div>
      </div>`
    )
    .join("");
}

function disconnectListObserver() {
  if (listObserver) {
    listObserver.disconnect();
    listObserver = null;
  }
}

// O(1) row selection swap without destroying/rebuilding the receipt list (P0-1)
function updateSelectedRow(nextId) {
  receiptListEl.querySelector(".receipt-row-item.is-selected")?.classList.remove("is-selected");
  if (nextId) {
    receiptListEl
      .querySelector(`.receipt-row-item[data-receipt-id="${CSS.escape(nextId)}"]`)
      ?.classList.add("is-selected");
  }
}

function buildReceiptRowElement(rec, selectedId) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `receipt-row-item ${rec.id === selectedId ? "is-selected" : ""}`;
  btn.dataset.receiptId = rec.id;
  const isVerified = rec.status === "VERIFIED";
  const dateLabel = rec.receipt_date
    ? String(rec.receipt_date).slice(0, 10)
    : String(rec.created_at || "").slice(0, 10);

  btn.innerHTML = `
    <div class="rec-row-top">
      <span class="rec-row-merchant">${escapeHtml(rec.merchant_name || t("list_untitled"))}</span>
      <span class="rec-row-total mono">${escapeHtml(formatTRY(rec.grand_total))}</span>
    </div>
    <div class="rec-row-bottom">
      <span class="rec-row-meta">${escapeHtml(translateCategory(rec.category))} · ${escapeHtml(dateLabel)}</span>
      <span class="status-dot ${isVerified ? "dot-verified" : "dot-review"}">
        ${escapeHtml(isVerified ? t("list_status_verified") : t("list_status_review"))}
      </span>
    </div>
  `;
  return btn;
}

function renderReceiptList() {
  disconnectListObserver();
  updateStatusTabCounts();
  renderCategoryChip();
  clearSearchBtn.hidden = !(searchInput.value || "").length;
  uploadCtrl?.setCompact(receiptCache.length > 0);

  if (isFetchingPage && receiptCache.length === 0) {
    receiptListEl.innerHTML = createSkeletonRowsHtml(5);
    return;
  }

  receiptListEl.innerHTML = "";
  const selectedId = optimisticSelectedId || inspector?.getCurrentId();
  const filtered = getFilteredReceipts();

  if (!filtered.length && !hasMoreReceipts) {
    receiptListEl.innerHTML = `<p class="empty-muted">${escapeHtml(t("list_empty"))}</p>`;
    return;
  }

  const frag = document.createDocumentFragment();
  filtered.forEach((rec) => {
    frag.appendChild(buildReceiptRowElement(rec, selectedId));
  });

  // Prevent Pagination Fetch Storm (P0-1): when filters leave 0 visible rows while more exist,
  // render a manual "Load more" button instead of auto-looping IntersectionObserver fetches.
  if (hasMoreReceipts) {
    if (filtered.length === 0) {
      const wrap = document.createElement("div");
      wrap.className = "lazy-load-more-wrap";
      const msg = document.createElement("p");
      msg.className = "empty-muted";
      msg.textContent = t("list_empty");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-sm btn-outline";
      btn.dataset.loadMore = "1";
      btn.textContent = t("list_load_more");
      wrap.appendChild(msg);
      wrap.appendChild(btn);
      frag.appendChild(wrap);
    } else {
      const sentinel = document.createElement("div");
      sentinel.className = "lazy-list-sentinel";
      sentinel.innerHTML = createSkeletonRowsHtml(2);
      frag.appendChild(sentinel);

      receiptListEl.appendChild(frag);
      if ("IntersectionObserver" in window) {
        listObserver = new IntersectionObserver(
          (entries) => {
            if (entries.some((e) => e.isIntersecting) && !isFetchingPage && hasMoreReceipts) {
              fetchReceiptsPage({ reset: false, selectFirstIfEmpty: false });
            }
          },
          { root: receiptListEl, rootMargin: "120px" }
        );
        listObserver.observe(sentinel);
      }
      return;
    }
  }

  receiptListEl.appendChild(frag);
}

// Single delegated click listener for the entire receipt queue (P0-1)
receiptListEl.addEventListener("click", (e) => {
  const loadMoreBtn = e.target.closest("[data-load-more]");
  if (loadMoreBtn) {
    fetchReceiptsPage({ reset: false, selectFirstIfEmpty: false });
    return;
  }
  const rowBtn = e.target.closest(".receipt-row-item[data-receipt-id]");
  if (rowBtn?.dataset.receiptId) {
    selectReceipt(rowBtn.dataset.receiptId);
  }
});

async function selectReceipt(receiptId) {
  await ensureWorkspaceModules();
  if (receiptId === inspector?.getCurrentId() && !optimisticSelectedId) return;
  const ok = await guardUnsavedChanges();
  if (!ok) return;

  const seq = ++openSeq;
  optimisticSelectedId = receiptId;
  updateSelectedRow(receiptId); // O(1) swap — zero DOM rebuild!
  try {
    await inspector.openById(receiptId);
    if (seq === openSeq) {
      optimisticSelectedId = null;
      updateSelectedRow(receiptId);
    }
  } catch (err) {
    if (seq === openSeq) {
      optimisticSelectedId = null;
      updateSelectedRow(inspector?.getCurrentId() || null);
      showToast(err.message, "error");
    }
  }
}

async function fetchReceiptsPage({ reset = false, selectFirstIfEmpty = false } = {}) {
  if (isFetchingPage) return;
  if (reset) {
    nextOffset = 0;
    hasMoreReceipts = true;
    receiptCache = [];
  }
  if (!hasMoreReceipts) return;

  isFetchingPage = true;
  if (reset) renderReceiptList();

  try {
    const resp = await authFetch(`/api/v1/receipts?limit=${PAGE_SIZE}&offset=${nextOffset}`);
    if (!resp.ok) {
      hasMoreReceipts = false;
      return;
    }
    const page = (await resp.json()).map(enrichReceiptSearchIndex);
    if (reset) {
      receiptCache = page;
    } else {
      const seen = new Set(receiptCache.map((r) => r.id));
      page.forEach((r) => {
        if (!seen.has(r.id)) receiptCache.push(r);
      });
    }
    nextOffset += page.length;
    hasMoreReceipts = page.length === PAGE_SIZE;
  } finally {
    isFetchingPage = false;
    renderReceiptList();
  }

  if (selectFirstIfEmpty && receiptCache.length > 0 && !inspector?.getCurrentId()) {
    await selectReceipt(receiptCache[0].id);
  }
}

// Smart timeout-driven 2-minute inactivity warning (sleeps until T-120s instead of 1s polling) (P2-2)
function stopSessionWarningMonitor() {
  if (sessionTimeoutId) {
    clearTimeout(sessionTimeoutId);
    sessionTimeoutId = null;
  }
  if (sessionCountdownId) {
    clearInterval(sessionCountdownId);
    sessionCountdownId = null;
  }
  sessionBanner.hidden = true;
}

function scheduleSessionWarningMonitor() {
  stopSessionWarningMonitor();
  if (!isAuthenticated()) return;

  const rem = getSecondsUntilInactivityExpiry();
  if (rem === null) return;

  const renderCountdownTick = () => {
    const left = getSecondsUntilInactivityExpiry();
    if (!isAuthenticated() || left === null) {
      stopSessionWarningMonitor();
      return;
    }
    if (left > 120) {
      // Activity extended the session; go back to sleep until T-120s
      scheduleSessionWarningMonitor();
      return;
    }
    if (left <= 0) {
      stopSessionWarningMonitor();
      refreshSession().then((res) => {
        if (!res.ok) enterAuthGate(res.reason || t("auth_timeout_msg"));
        else scheduleSessionWarningMonitor();
      });
      return;
    }
    const mm = String(Math.floor(left / 60)).padStart(2, "0");
    const ss = String(left % 60).padStart(2, "0");
    sessionCountdown.textContent = `${t("session_expiring_prefix")} ${mm}:${ss} ${t("session_expiring_suffix")}`;
    sessionBanner.hidden = false;
  };

  if (rem > 120) {
    sessionTimeoutId = setTimeout(scheduleSessionWarningMonitor, (rem - 119) * 1000);
  } else {
    renderCountdownTick();
    sessionCountdownId = setInterval(renderCountdownTick, 1000);
  }
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && isAuthenticated()) {
    scheduleSessionWarningMonitor();
  }
});

async function enterAuthenticatedShell() {
  const user = getCurrentUser();
  userBadge.textContent = user ? user.full_name : "";
  userBadge.title = user ? `${user.full_name} (${user.email})` : "";

  authGate.hidden = true;
  appShell.hidden = false;
  scheduleSessionWarningMonitor();
  await ensureWorkspaceModules();
  await showView("workspace");
  await Promise.all([
    fetchReceiptsPage({ reset: true, selectFirstIfEmpty: true }),
    orgManager.loadAndCheckOnboarding(),
  ]);
}

function enterAuthGate(reason = "") {
  stopSessionWarningMonitor();
  disconnectListObserver();
  appShell.hidden = true;
  authGate.hidden = false;
  receiptCache = [];
  nextOffset = 0;
  hasMoreReceipts = true;
  optimisticSelectedId = null;
  categoryChipFilter = "";
  statusFilter = "";
  searchInput.value = "";
  // Prevent cross-user data leakage across shared sessions (P1-1)
  inspector?.clear();
  analytics?.reset();
  uploadCtrl?.reset();
  orgManager?.reset();
  if (reason) showAuthAlert("warning", reason);
}

// Password visibility toggle
togglePwBtn?.addEventListener("click", () => {
  const showing = authPassword.type === "text";
  authPassword.type = showing ? "password" : "text";
  togglePwBtn.setAttribute("aria-label", showing ? t("auth_show_pw") : t("auth_hide_pw"));
  togglePwBtn.classList.toggle("is-showing", !showing);
});

// Language buttons (EN / TR)
document.querySelectorAll("[data-lang-btn]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const lang = btn.getAttribute("data-lang-btn");
    setLang(lang);
    document.querySelectorAll("[data-lang-btn]").forEach((b) => {
      b.classList.toggle("is-active", b.getAttribute("data-lang-btn") === lang);
    });
    if (authHeading) {
      authHeading.textContent = authMode === "register" ? t("auth_tab_register") : t("auth_tab_signin");
    }
    setAuthSubmitLabel(authMode === "register" ? t("auth_register_btn") : t("auth_signin_btn"));
    if (isAuthenticated()) {
      receiptCache.forEach(enrichReceiptSearchIndex);
      renderReceiptList();
    }
    inspector?.refreshTranslations();
    analytics?.rerender();
    orgManager?.refreshTranslations();
  });
});

// Top Navigation & Footer Links
document.querySelectorAll("[data-nav-view]").forEach((btn) => {
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    showView(btn.getAttribute("data-nav-view"));
  });
});

/**
 * Speculatively prefetches workspace ES module chunks (code only, zero private API calls)
 * once the user enters a valid email and starts entering their password — keeping initial
 * Sign In first-paint fast while making post-login entry near-instant.
 */
function prefetchWorkspaceModules() {
  if (workspacePrefetched || workspaceInitPromise) return;
  workspacePrefetched = true;
  Promise.allSettled([
    import("./organization.js?v=20261213i"),
    import("./inspector.js?v=20261214c"),
    import("./upload.js?v=20261214a"),
  ]);
}

// Auth tabs & form
tabSignin.addEventListener("click", () => setAuthMode("signin"));
tabRegister.addEventListener("click", () => setAuthMode("register"));

forgotPwBtn?.addEventListener("click", () => {
  if (!forgotPwInfo) return;
  const opening = forgotPwInfo.hidden;
  forgotPwInfo.hidden = !opening;
  forgotPwBtn.setAttribute("aria-expanded", String(opening));
});

authPassword.addEventListener("focus", () => {
  if (authEmail.value.trim() && authEmail.checkValidity()) {
    prefetchWorkspaceModules();
  }
});

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  showAuthAlert(null, "");
  authSubmitBtn.disabled = true;
  setAuthSubmitLabel(authMode === "register" ? t("auth_register_busy") : t("auth_signin_busy"));
  try {
    if (authMode === "register") {
      const registeredEmail = authEmail.value.trim();
      await trackSync(() => register(authFullName.value.trim(), registeredEmail, authPassword.value));
      // Clear auto-issued registration session so the user signs in cleanly after the transition
      await logout().catch(() => {});
      authPassword.value = "";
      authFullName.value = "";

      // Play 60fps GPU-composited Extended Receipt Logo transition -> smooth Sign-In handoff
      const animPromise = playRegistrationReceiptTransition();
      setTimeout(() => {
        setAuthMode("signin");
        authEmail.value = registeredEmail;
        showAuthAlert("success", t("auth_registered_signin"));
      }, 220);
      await animPromise;

      const panel = authGate.querySelector(".auth-panel");
      if (panel) {
        panel.classList.remove("is-handoff-in");
        void panel.offsetWidth;
        panel.classList.add("is-handoff-in");
      }
      authPassword.focus();
    } else {
      await trackSync(() => login(authEmail.value.trim(), authPassword.value));
      authPassword.value = "";
      await enterAuthenticatedShell();
    }
  } catch (err) {
    showAuthAlert("error", err.message);
  } finally {
    authSubmitBtn.disabled = false;
    setAuthSubmitLabel(authMode === "register" ? t("auth_register_btn") : t("auth_signin_btn"));
  }
});

signOutBtn.addEventListener("click", async () => {
  await trackSync(() => logout());
  enterAuthGate(t("auth_signed_out"));
});

revokeAllBtn.addEventListener("click", async () => {
  const ok = await confirmDialog({
    title: t("confirm_revoke_title"),
    message: t("confirm_revoke_body"),
    confirmLabel: t("revoke_all"),
    danger: true,
  });
  if (!ok) return;
  await trackSync(() => logoutAllDevices());
  enterAuthGate(t("auth_revoked_all"));
});

staySignedInBtn?.addEventListener("click", async () => {
  const res = await refreshSession();
  if (res.ok) {
    scheduleSessionWarningMonitor();
    showToast("Session extended for 15 minutes.", "success");
  } else {
    enterAuthGate(res.reason || t("auth_timeout_msg"));
  }
});

// Sidebar triage filters & 200ms debounced search (P0-1)
statusTabsEl.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-status-tab]");
  if (!btn) return;
  statusFilter = btn.dataset.statusTab;
  renderReceiptList();
});

searchInput.addEventListener("input", () => {
  clearSearchBtn.hidden = !(searchInput.value || "").length;
  if (searchDebounceId) clearTimeout(searchDebounceId);
  searchDebounceId = setTimeout(() => {
    searchDebounceId = null;
    renderReceiptList();
  }, 200);
});

clearSearchBtn.addEventListener("click", () => {
  if (searchDebounceId) clearTimeout(searchDebounceId);
  searchInput.value = "";
  renderReceiptList();
  searchInput.focus();
});

clearCatChipBtn.addEventListener("click", () => {
  categoryChipFilter = "";
  renderReceiptList();
});

// Keyboard shortcuts
document.addEventListener("keydown", (e) => {
  if (appShell.hidden || orgManager?.isModalOpen()) return;

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && activeView === "workspace") {
    if (inspector?.getCurrentId()) {
      e.preventDefault();
      inspector.submitForm();
    }
    return;
  }

  const tag = (document.activeElement?.tagName || "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

  if (e.key === "Escape") {
    inspector?.clearActiveBox();
    return;
  }
  if (activeView !== "workspace") return;

  if (e.key.toLowerCase() === "b" && inspector?.getCurrentId()) {
    inspector.toggleBoxes();
  } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    const filtered = getFilteredReceipts();
    if (!filtered.length) return;
    e.preventDefault();
    const curId = optimisticSelectedId || inspector?.getCurrentId();
    const curIdx = filtered.findIndex((r) => r.id === curId);
    const delta = e.key === "ArrowDown" ? 1 : -1;
    const nextIdx = curIdx < 0 ? 0 : Math.max(0, Math.min(filtered.length - 1, curIdx + delta));
    selectReceipt(filtered[nextIdx].id);
  }
});

setSessionExpiredHandler((reason) => {
  enterAuthGate(reason || t("auth_timeout_msg"));
});

// Synchronized Boot: explicitly preloads fonts so FOUT never flickers after medallion fades out (P1-3)
async function boot() {
  applyStaticTranslations();
  setAuthMode("signin");
  initLazyReveal();

  const failsafe = setTimeout(() => {
    if (authGate.hidden && appShell.hidden) {
      enterAuthGate("");
    }
    finishInitialSync();
  }, 4000);

  try {
    const fontsReady = document.fonts?.load
      ? Promise.allSettled([
          document.fonts.load("400 15px Inter"),
          document.fonts.load("600 15px Inter"),
          document.fonts.load("700 20px Manrope"),
          document.fonts.load("600 14px 'JetBrains Mono'"),
        ])
      : Promise.resolve();

    const [restored] = await Promise.all([
      refreshSession().catch(() => ({ ok: false })),
      fontsReady,
    ]);
    if (restored.ok) {
      await enterAuthenticatedShell();
    } else {
      enterAuthGate("");
    }
  } catch {
    enterAuthGate("");
  } finally {
    clearTimeout(failsafe);
    finishInitialSync();
  }
}

boot();
