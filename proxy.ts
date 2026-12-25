import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { StatusCodes } from "http-status-codes";
import { SESSION_COOKIE_NAME, getSessionUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/api/errors";
import { sanitizeRedirectPath } from "@/lib/redirect";
import { RateLimitError, anonymousLimiter, enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  isAdminPanel,
  isDeviceApi,
  isFactoryApi,
  isPublicApi,
  isPublicAsset,
} from "@/lib/proxy/routes";
import { applySecurityHeaders } from "@/lib/proxy/security-headers";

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
    return res;
  }

  // Signed-out traffic is counted per address, including revoked sessions. Made-up cookies end up
  // here too, but without a query: getSessionUser checks their signature first.
  try {
    await enforceRateLimit(anonymousLimiter, getClientIp(request));
  } catch (err: unknown) {
    if (!(err instanceof RateLimitError)) throw err;
    return toErrorResponse(err);
  }

  if (pathname.startsWith("/api")) {
    const res = NextResponse.json({ error: "Unauthorized" }, { status: StatusCodes.UNAUTHORIZED });
    clearStaleSessionCookie(res, sessionToken);
    return res;
  }

  const loginUrl = new URL("/login", request.url);
  const safeTarget = sanitizeRedirectPath(`${pathname}${search}`);
  if (safeTarget !== "/") {
    loginUrl.searchParams.set("next", safeTarget);
  }
  const res = NextResponse.redirect(loginUrl);
  clearStaleSessionCookie(res, sessionToken);
  return res;
}

export async function proxy(request: NextRequest) {
  if (isPublicAsset(request.nextUrl.pathname)) {
    return NextResponse.next();
  }
  return applySecurityHeaders(await route(request));
}

async function route(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  if (
    isPublicApi(pathname) ||
    isDeviceApi(request) ||
    isFactoryApi(request) ||
    isAdminPanel(pathname)
  ) {
    return NextResponse.next();
  }

  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  // API routes look the session up themselves (handleApiRoute), so here a cookie is enough:
  // one database lookup per call. Only cookieless calls are turned away and rate-limited here.
  if (pathname.startsWith("/api")) {
    return sessionToken ? NextResponse.next() : handleUnauthenticatedRequest(request, undefined);
  }

  let session = null;
  if (sessionToken) {
    try {
      session = await getSessionUser(sessionToken);
    } catch (err: unknown) {
      // The session store could not be read. Keep the cookie: the session may be fine.
      console.error("[proxy] Session lookup failed:", err);
      return new NextResponse("Service temporarily unavailable. Please try again.", {
        status: StatusCodes.SERVICE_UNAVAILABLE,
        headers: { "Retry-After": "5" },
      });
    }
  }

  if (!session) {
    return handleUnauthenticatedRequest(request, sessionToken);
  }

  if (pathname === "/login") {
    const safeNext = sanitizeRedirectPath(request.nextUrl.searchParams.get("next"));
    return NextResponse.redirect(new URL(safeNext, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    {
      source:
        "/((?!api/|_next/static|_next/image|favicon\\.ico|logo\\.png|icon\\.png|apple-icon\\.png|robots\\.txt).*)",
      // Page prefetches skip the proxy and its session lookup: they only fetch the route's
      // shell, the real navigation still passes through here, and pages re-read the session.
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    // API routes always pass through: the prefetch headers are client-controlled, and calls
    // without a cookie are turned away and rate-limited here.
    "/api/:path*",
  ],
};
