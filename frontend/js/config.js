/**
 * FişAnalytics — Layer 1 Runtime Configuration
 * Automatically targets local Layer 2 FastAPI gateway in dev, or reads a
 * window.__FIS_API_BASE__ override when deployed on Netlify against an HTTPS gateway.
 */

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", ""]);

export function getApiBaseUrl() {
  if (typeof window !== "undefined" && window.__FIS_API_BASE__) {
    return String(window.__FIS_API_BASE__).replace(/\/+$/, "");
  }
  const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
  if (LOCAL_HOSTS.has(host)) {
    return `http://${host || "localhost"}:8000`;
  }
  // In Netlify production, set window.__FIS_API_BASE__ or configure the API subdomain
  return `${window.location.origin}`;
}

export const CONFIDENCE_THRESHOLD = 0.85;
export const MAX_UPLOAD_SIZE_BYTES = 15 * 1024 * 1024;
export const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".pdf"];
export const RECEIPT_CATEGORIES = [
  "Grocery",
  "Dining",
  "Fuel",
  "Retail",
  "Transport",
  "Pharmacy",
  "Other",
];
export const KDV_TIERS = [1, 10, 20];
