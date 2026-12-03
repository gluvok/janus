import type { NextRequest } from "next/server";
import { ADMIN_PANEL_PATH } from "@/lib/auth/admin-panel-path";

const PUBLIC_ASSET_PATHS = new Set(["/favicon.ico", "/logo.png", "/icon.png"]);
// Reached without a session: sign-in, sign-out and the keep-warm health check.
const PUBLIC_API_PATHS = new Set(["/api/auth/login", "/api/auth/logout", "/api/health"]);

export function isPublicAsset(pathname: string): boolean {
  return pathname.startsWith("/_next") || PUBLIC_ASSET_PATHS.has(pathname);
}

export function isPublicApi(pathname: string): boolean {
  return PUBLIC_API_PATHS.has(pathname);
}

// Hardware endpoints authenticate via x-api-key inside the route handler, not a session cookie.
export function isDeviceApi(request: NextRequest): boolean {
  return request.method === "POST" && request.nextUrl.pathname === "/api/entries/automatic";
}

// The onboarding panel has no session; its routes check the panel password themselves.
export function isAdminPanel(pathname: string): boolean {
  return pathname === ADMIN_PANEL_PATH || pathname.startsWith(`/api${ADMIN_PANEL_PATH}/`);
}
