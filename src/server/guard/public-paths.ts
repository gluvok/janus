// Reached without a session: sign-in, sign-out, the keep-warm health check, and the device
// endpoint, which authenticates with x-api-key inside its route handler.
const PUBLIC_API = new Set([
  "POST /api/login",
  "POST /api/logout",
  "GET /api/health",
  "POST /api/entries/automatic",
  "GET /api/v1/weighments/automatic",
  "GET /api/v1/weighments/manual",
  "GET /api/v1/entries/automatic",
  "GET /api/v1/entries/manual",
  // Void's cron trigger: Void refuses it without its own token (x-void-dev-trigger / x-void-internal).
  "POST /__void/scheduled",
]);

// The files in public/, exact paths only: the signed-out login page loads logo.png, and crawlers
// read robots.txt.
const PUBLIC_FILES = new Set([
  "/favicon.ico",
  "/logo.png",
  "/icon.png",
  "/apple-icon.png",
  "/robots.txt",
]);

// The onboarding panel has no session; its routes check the panel password themselves.
const ADMIN_PANEL_PATH = "/quiet-harbor-gate";

// The only Better Auth endpoint we serve. Every other one (sign-in/username, update-user, sign-out,
// callback/:id, ...) would skip our limiters and session rules; sign-out goes through /api/logout.
// get-session returns the caller's own session, for a client-side read; nothing here calls it yet.
const AUTH_ALLOWED = new Set(["/api/auth/get-session"]);

// Vite serves source modules through the Worker in dev; built assets never reach it in production.
const DEV_SOURCE_PREFIXES = ["/@", "/src/", "/pages/", "/node_modules/", "/.void/"];

/** Takes the raw pathname: only the exact, canonical form of an entry is public. */
export function isPublicPath(method: string, path: string): boolean {
  return (
    path === "/login" ||
    (import.meta.env.DEV && DEV_SOURCE_PREFIXES.some((prefix) => path.startsWith(prefix))) ||
    PUBLIC_API.has(`${method} ${path}`) ||
    ((method === "GET" || method === "HEAD") && PUBLIC_FILES.has(path)) ||
    path === ADMIN_PANEL_PATH ||
    path.startsWith(`/api${ADMIN_PANEL_PATH}/`) ||
    AUTH_ALLOWED.has(path) ||
    (import.meta.env.DEV && path === "/api/seed-photos")
  );
}

const FACTORY_PHOTO_PATH = /^\/api\/photos\/\d+\/[\w.-]+$/;

/** Factory systems reading /api/v1 fetch its photo URLs with the same x-api-key header. */
export function isFactoryPhotoApi(method: string, path: string, hasApiKey: boolean): boolean {
  return hasApiKey && method === "GET" && FACTORY_PHOTO_PATH.test(path);
}

/**
 * The form every guard check matches on: percent-decoded once, lower-cased, `//` collapsed and
 * no trailing `/`. Null when the encoding is malformed, or still holds a `%` after one decode
 * (a double encoding), so the result never changes when normalised again.
 */
export function normalizePath(path: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return null;
  }
  if (decoded.includes("%")) return null;
  const collapsed = decoded.toLowerCase().replace(/\/{2,}/g, "/");
  return collapsed.length > 1 && collapsed.endsWith("/") ? collapsed.slice(0, -1) : collapsed;
}

/** Takes a normalised path; true for every Better Auth path we don't serve. */
export function isBlockedAuthPath(path: string): boolean {
  return (path === "/api/auth" || path.startsWith("/api/auth/")) && !AUTH_ALLOWED.has(path);
}
