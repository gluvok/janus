import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { StatusCodes } from "http-status-codes";
import { SESSION_COOKIE_NAME, getSessionUser } from "@/lib/auth";
import { rateLimitResponse } from "@/lib/api-handler";
import { sanitizeRedirectPath } from "@/lib/utils";
import { ADMIN_PANEL_PATH } from "@/lib/admin-panel-path";
import { RateLimitError, anonymousLimiter, enforceRateLimit, getClientIp } from "@/lib/rate-limit";

const PUBLIC_ASSET_PATHS = new Set(["/favicon.ico", "/logo.png", "/icon.png"]);
const PUBLIC_AUTH_API_PATHS = new Set(["/api/auth/login", "/api/auth/logout"]);

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "X-DNS-Prefetch-Control": "off",
};

function isPublicAsset(pathname: string): boolean {
  return pathname.startsWith("/_next") || PUBLIC_ASSET_PATHS.has(pathname);
}

function isPublicAuthApi(pathname: string): boolean {
  return PUBLIC_AUTH_API_PATHS.has(pathname);
}

// Hardware endpoints authenticate via x-api-key inside the route handler, not a session cookie.
function isDeviceApi(request: NextRequest): boolean {
  return request.method === "POST" && request.nextUrl.pathname === "/api/entries/automatic";
}

// The onboarding panel has no session; its routes check the panel password themselves.
function isAdminPanel(pathname: string): boolean {
  return pathname === ADMIN_PANEL_PATH || pathname.startsWith(`/api${ADMIN_PANEL_PATH}/`);
}

function applySecurityHeaders(response: NextResponse): NextResponse {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  if (process.env.NODE_ENV === "production") {
    response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  return response;
}

function clearStaleSessionCookie(response: NextResponse, sessionToken: string | undefined): void {
  if (sessionToken) {
    response.cookies.delete(SESSION_COOKIE_NAME);
  }
}

async function handleUnauthenticatedRequest(
  request: NextRequest,
  sessionToken: string | undefined,
): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;

  if (pathname === "/login") {
    const res = NextResponse.next();
    clearStaleSessionCookie(res, sessionToken);
    return applySecurityHeaders(res);
  }

  // Signed-out traffic is counted per address, so nobody can hammer the session lookup.
  try {
    await enforceRateLimit(anonymousLimiter, getClientIp(request));
  } catch (err: unknown) {
    if (!(err instanceof RateLimitError)) throw err;
    return applySecurityHeaders(rateLimitResponse(err));
  }

  if (pathname.startsWith("/api")) {
    const res = NextResponse.json({ error: "Unauthorized" }, { status: StatusCodes.UNAUTHORIZED });
    clearStaleSessionCookie(res, sessionToken);
    return applySecurityHeaders(res);
  }

  const loginUrl = new URL("/login", request.url);
  const safeTarget = sanitizeRedirectPath(`${pathname}${search}`);
  if (safeTarget !== "/") {
    loginUrl.searchParams.set("next", safeTarget);
  }
  const res = NextResponse.redirect(loginUrl);
  clearStaleSessionCookie(res, sessionToken);
  return applySecurityHeaders(res);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicAsset(pathname)) {
    return NextResponse.next();
  }

  if (isPublicAuthApi(pathname) || isDeviceApi(request) || isAdminPanel(pathname)) {
    return applySecurityHeaders(NextResponse.next());
  }

  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = sessionToken ? await getSessionUser(sessionToken) : null;

  if (!session) {
    return handleUnauthenticatedRequest(request, sessionToken);
  }

  if (pathname === "/login") {
    const safeNext = sanitizeRedirectPath(request.nextUrl.searchParams.get("next"));
    return applySecurityHeaders(NextResponse.redirect(new URL(safeNext, request.url)));
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|logo\\.png|icon\\.png).*)"],
};
