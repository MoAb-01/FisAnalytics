/**
 * FişAnalytics — Anti-Flicker Synchronization Loading & Lazy-Reveal Coordinator
 *
 * Implements:
 *   1. Full-page boot circular medallion dismissal with `hidden = true` post-transition (0 idle CPU/GPU cost)
 *   2. Reference-counted live sync indicator with 150ms show-delay & 350ms min-visible hold (zero flicker)
 *   3. Self-disconnecting IntersectionObserver lazy reveal
 */

let _inFlight = 0;
let _bootDone = false;
let _visibleSince = 0;
let _showTimer = null;
let _hideTimer = null;

const SHOW_DELAY_MS = 150;
const MIN_VISIBLE_MS = 350;

function _setSyncClasses(active) {
  const headerMedallion = document.getElementById("headerSyncMedallion");
  const topBar = document.getElementById("syncHairlineBar");
  headerMedallion?.classList.toggle("is-syncing", active);
  topBar?.classList.toggle("is-syncing", active);
}

function _updateLiveSyncVisuals() {
  if (_inFlight > 0) {
    if (_hideTimer) {
      clearTimeout(_hideTimer);
      _hideTimer = null;
    }
    if (_visibleSince > 0 || _showTimer) return;
    _showTimer = setTimeout(() => {
      _showTimer = null;
      if (_inFlight > 0) {
        _visibleSince = performance.now();
        _setSyncClasses(true);
      }
    }, SHOW_DELAY_MS);
  } else {
    if (_showTimer) {
      clearTimeout(_showTimer);
      _showTimer = null;
    }
    if (_visibleSince === 0) return;
    if (_hideTimer) clearTimeout(_hideTimer);
    const elapsed = performance.now() - _visibleSince;
    const wait = Math.max(0, MIN_VISIBLE_MS - elapsed);
    _hideTimer = setTimeout(() => {
      _hideTimer = null;
      if (_inFlight === 0) {
        _visibleSince = 0;
        _setSyncClasses(false);
      }
    }, wait);
  }
}

export function beginSync() {
  _inFlight++;
  _updateLiveSyncVisuals();
}

export function endSync() {
  _inFlight = Math.max(0, _inFlight - 1);
  _updateLiveSyncVisuals();
}

export async function trackSync(promiseOrFn) {
  beginSync();
  try {
    return typeof promiseOrFn === "function" ? await promiseOrFn() : await promiseOrFn;
  } finally {
    endSync();
  }
}

/**
 * Dismisses the full-page circular medallion loader cleanly and sets `hidden = true`
 * once the fade-out finishes so zero idle GPU/CPU animations persist (P0-3).
 */
export function finishInitialSync() {
  if (_bootDone) return;
  _bootDone = true;

  const loader = document.getElementById("pageLoader");
  if (!loader) {
    document.body.classList.remove("is-loading");
    return;
  }

  const removeFromPaint = () => {
    loader.hidden = true;
  };

  requestAnimationFrame(() => {
    setTimeout(() => {
      loader.classList.add("is-done");
      document.body.classList.remove("is-loading");
      loader.addEventListener("transitionend", removeFromPaint, { once: true });
      setTimeout(removeFromPaint, 450);
    }, 100);
  });
}

/**
 * Observes `.lazy-reveal` sections and disconnects the observer once all have revealed (P2-2).
 */
export function initLazyReveal() {
  const targets = document.querySelectorAll(".lazy-reveal");
  if (!targets.length) return;

  if (!("IntersectionObserver" in window)) {
    targets.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  let remaining = targets.length;
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
          remaining--;
          if (remaining <= 0) io.disconnect();
        }
      });
    },
    { rootMargin: "40px 0px", threshold: 0.05 }
  );

  targets.forEach((el) => io.observe(el));
}
