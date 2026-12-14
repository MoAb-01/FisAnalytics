/**
 * FişAnalytics — Dual-Token Authentication Client (Layer 1)
 *
 * Security Rules Enforced:
 *  - Access Token is kept strictly in private JS module memory (NEVER localStorage/sessionStorage).
 *  - Refresh Token is managed exclusively in an HttpOnly cookie (`credentials: 'include'`).
 *  - CSRF Protection: sends `X-Requested-With: XMLHttpRequest` on cookie endpoints (`/refresh`, `/logout`).
 *  - Silent 401 Renewal: deduplicated single-flight refresh with 1 transparent retry.
 *  - Tracks sliding activity timestamp so Layer 1 can warn the user 2 minutes before 15-min timeout.
 */

import { getApiBaseUrl } from "./config.js";
import { beginSync, endSync } from "./sync-loader.js";

let _accessToken = null;
let _currentUser = null;
let _inactivityMinutes = 15;
let _lastActivityMs = 0;
let _refreshInFlight = null;
let _onSessionExpired = null;

export function setSessionExpiredHandler(fn) {
  _onSessionExpired = fn;
}

export function getCurrentUser() {
  return _currentUser;
}

export function getInactivityMinutes() {
  return _inactivityMinutes;
}

export function getSecondsUntilInactivityExpiry() {
  if (!_accessToken || !_lastActivityMs) return null;
  const elapsedSec = (Date.now() - _lastActivityMs) / 1000;
  return Math.max(0, Math.floor(_inactivityMinutes * 60 - elapsedSec));
}

export function isAuthenticated() {
  return Boolean(_accessToken && _currentUser);
}

function _touchActivity() {
  _lastActivityMs = Date.now();
}

function _storeSession(authPayload) {
  _accessToken = authPayload.access_token;
  _currentUser = authPayload.user;
  _inactivityMinutes = authPayload.inactivity_timeout_minutes || 15;
  _touchActivity();
}

function _clearSession() {
  _accessToken = null;
  _currentUser = null;
  _lastActivityMs = 0;
}

function extractApiError(data, fallback) {
  const detail = data?.detail;
  if (typeof detail === "string" && detail) return detail;
  if (Array.isArray(detail)) {
    return detail.map((d) => d?.msg || JSON.stringify(d)).join("; ");
  }
  if (detail && typeof detail === "object" && detail.message) return detail.message;
  return fallback;
}

export function formatErrorDetail(data, fallback) {
  return extractApiError(data, fallback);
}

/**
 * Attempts silent session restoration or renewal using the HttpOnly refresh cookie + CSRF header.
 */
export async function refreshSession() {
  if (_refreshInFlight) return _refreshInFlight;

  _refreshInFlight = (async () => {
    beginSync();
    try {
      const resp = await fetch(`${getApiBaseUrl()}/api/v1/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "X-Requested-With": "XMLHttpRequest" },
      });
      if (!resp.ok) {
        let reason = "Your session expired. Please sign in again.";
        try {
          const err = await resp.json();
          reason = extractApiError(err, reason);
        } catch {
          // ignore JSON parse errors
        }
        _clearSession();
        return { ok: false, reason };
      }
      const data = await resp.json();
      _storeSession(data);
      return { ok: true, user: data.user };
    } finally {
      endSync();
    }
  })();

  try {
    return await _refreshInFlight;
  } finally {
    _refreshInFlight = null;
  }
}

export async function login(email, password) {
  const resp = await fetch(`${getApiBaseUrl()}/api/v1/auth/login`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(extractApiError(data, "Sign-in failed."));
  }
  _storeSession(data);
  return data.user;
}

export async function register(fullName, email, password) {
  const resp = await fetch(`${getApiBaseUrl()}/api/v1/auth/register`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ full_name: fullName, email, password }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(extractApiError(data, "Account creation failed."));
  }
  _storeSession(data);
  return data.user;
}

export async function logout() {
  try {
    await fetch(`${getApiBaseUrl()}/api/v1/auth/logout`, {
      method: "POST",
      credentials: "include",
      headers: { "X-Requested-With": "XMLHttpRequest" },
    });
  } finally {
    _clearSession();
  }
}

export async function logoutAllDevices() {
  try {
    await authFetch("/api/v1/auth/logout-all", { method: "POST" });
  } finally {
    _clearSession();
  }
}

/**
 * Authenticated fetch wrapper with automatic silent 401 renewal + 1 transparent retry.
 */
export async function authFetch(path, options = {}, _retried = false) {
  const url = path.startsWith("http") ? path : `${getApiBaseUrl()}${path}`;
  const headers = new Headers(options.headers || {});
  if (_accessToken) {
    headers.set("Authorization", `Bearer ${_accessToken}`);
  }

  beginSync();
  let resp;
  try {
    resp = await fetch(url, {
      ...options,
      headers,
      credentials: "include",
    });
  } finally {
    endSync();
  }

  if (resp.status === 401 && !_retried) {
    const refreshed = await refreshSession();
    if (refreshed.ok) {
      return authFetch(path, options, true);
    }
    if (typeof _onSessionExpired === "function") {
      _onSessionExpired(refreshed.reason);
    }
    throw new Error(refreshed.reason || "Session expired.");
  }

  if (resp.ok) {
    _touchActivity();
  }
  return resp;
}

/**
 * Fetches a protected binary asset via authFetch and returns a Blob Object URL.
 */
export async function fetchAuthorizedBlobUrl(path) {
  const resp = await authFetch(path, { method: "GET" });
  if (!resp.ok) {
    throw new Error(`Failed to fetch protected asset (HTTP ${resp.status}).`);
  }
  const blob = await resp.blob();
  return URL.createObjectURL(blob);
}
