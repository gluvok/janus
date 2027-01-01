import "server-only";
import type { NextRequest } from "next/server";
import { ADMIN_PANEL_PATH } from "@/lib/auth/admin-panel-path";

// Reached without a session: sign-in, sign-out and the keep-warm health check.
const PUBLIC_API_PATHS = new Set(["/api/auth/login", "/api/auth/logout", "/api/health"]);

/** Next.js's own files outside the matcher's exclusions (static files are excluded there). */
export function isPublicAsset(pathname: string): boolean {
  return pathname.startsWith("/_next");
}

export function isPublicApi(pathname: string): boolean {
  return PUBLIC_API_PATHS.has(pathname);
}

// Hardware endpoints authenticate via x-api-key inside the route handler, not a session cookie.
export function isDeviceApi(request: NextRequest): boolean {
  return request.method === "POST" && request.nextUrl.pathname === "/api/entries/automatic";
}

const FACTORY_API_PATHS = new Set([
  "/api/v1/weighments/automatic",
  "/api/v1/weighments/manual",
  "/api/v1/entries/automatic",
  "/api/v1/entries/manual",
]);

// A factory's own systems read its records with the factory's x-api-key, checked in the route.
// Every method passes: the route answers a HEAD, and Next.js a 405 to the rest.
export function isFactoryApi(pathname: string): boolean {
  return FACTORY_API_PATHS.has(pathname);
}

// The onboarding panel has no session; its routes check the panel password themselves.
export function isAdminPanel(pathname: string): boolean {
  return pathname === ADMIN_PANEL_PATH || pathname.startsWith(`/api${ADMIN_PANEL_PATH}/`);
}
