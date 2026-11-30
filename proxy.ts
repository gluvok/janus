import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { StatusCodes } from "http-status-codes";
import { SESSION_COOKIE_NAME, getSessionUser } from "@/lib/auth";
import { sanitizeRedirectPath } from "@/lib/utils";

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

function stripUntrustedIdentityHeaders(headers: Headers): Headers {
  const sanitized = new Headers(headers);
  for (const key of Array.from(sanitized.keys())) {
    const lower = key.toLowerCase();
    if (lower.startsWith("x-user-") || lower.startsWith("x-factory-") || lower === "x-pathname") {
      sanitized.delete(key);
    }
  }
  return sanitized;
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

function handleUnauthenticatedRequest(
  request: NextRequest,
  cleanHeaders: Headers,
  sessionToken: string | undefined,
): NextResponse {
  const { pathname, search } = request.nextUrl;

  if (pathname === "/login") {
    const res = NextResponse.next({ request: { headers: cleanHeaders } });
    clearStaleSessionCookie(res, sessionToken);
    return applySecurityHeaders(res);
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

  const cleanHeaders = stripUntrustedIdentityHeaders(request.headers);

  if (isPublicAuthApi(pathname) || isDeviceApi(request)) {
    return applySecurityHeaders(NextResponse.next({ request: { headers: cleanHeaders } }));
  }

  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = sessionToken ? await getSessionUser(sessionToken) : null;

  if (!session) {
    return handleUnauthenticatedRequest(request, cleanHeaders, sessionToken);
  }

  if (pathname === "/login") {
    const safeNext = sanitizeRedirectPath(request.nextUrl.searchParams.get("next"));
    return applySecurityHeaders(NextResponse.redirect(new URL(safeNext, request.url)));
  }

  return applySecurityHeaders(NextResponse.next({ request: { headers: cleanHeaders } }));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|logo\\.png|icon\\.png).*)"],
};
