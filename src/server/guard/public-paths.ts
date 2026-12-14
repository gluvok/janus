// Reached without a session: sign-in, sign-out, the keep-warm health check, and the device
// endpoint, which authenticates with x-api-key inside its route handler.
const PUBLIC_API = new Set([
  "POST /api/login",
  "POST /api/logout",
  "GET /api/health",
  "POST /api/entries/automatic",
]);

// The onboarding panel has no session; its routes check the panel password themselves.
const ADMIN_PANEL_PATH = "/quiet-harbor-gate";

// The only Better Auth endpoints we serve. Every other one (sign-in/username, update-user, ...)
// would skip our limiters and session rules.
const AUTH_ALLOWED = new Set(["/api/auth/get-session", "/api/auth/sign-out"]);

// Vite serves source modules through the Worker in dev; built assets never reach it in production.
const DEV_SOURCE_PREFIXES = ["/@", "/src/", "/pages/", "/node_modules/", "/.void/"];

export function isPublicPath(method: string, path: string): boolean {
  return (
    path === "/login" ||
    (import.meta.env.DEV && DEV_SOURCE_PREFIXES.some((prefix) => path.startsWith(prefix))) ||
    PUBLIC_API.has(`${method} ${path}`) ||
    path === ADMIN_PANEL_PATH ||
    path.startsWith(`/api${ADMIN_PANEL_PATH}/`) ||
    AUTH_ALLOWED.has(path) ||
    (import.meta.env.DEV && path === "/api/seed-photos")
  );
}

export function isBlockedAuthPath(path: string): boolean {
  return path.startsWith("/api/auth/") && !AUTH_ALLOWED.has(path);
}
