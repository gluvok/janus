import "server-only";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { parseCookie } from "cookie";
import { AuthError, SESSION_COOKIE_NAME, getAuthSession } from "@/lib/auth";
import { hasRoleAccess } from "@/lib/rbac";
import {
  type RateLimiter,
  anonymousLimiter,
  enforceRateLimit,
  getClientIp,
} from "@/lib/rate-limit";
import type { User, UserRole } from "@/lib/schemas/users";
import type { Factory } from "@/lib/schemas/factory";
import { ServiceError, toErrorResponse } from "./errors";
import { assertSameOrigin } from "./request";

export interface ApiContext {
  user: User;
  factory: Factory;
}

export function requireRoles(context: ApiContext, allowedRoles: readonly UserRole[]): void {
  if (!hasRoleAccess(context.user.role, allowedRoles)) {
    throw new ServiceError("Forbidden", StatusCodes.FORBIDDEN);
  }
}

/**
 * Wraps a session-cookie API route: rejects cross-origin writes, verifies the session, spends
 * one request from `limiter` for that user, and keeps 500s from leaking stack traces or database
 * details. The limiter is required, so every route picks its own limit (lib/rate-limit/limiters.ts).
 */
export function handleApiRoute(
  handler: (request: Request, context: ApiContext) => Promise<NextResponse>,
  limiter: RateLimiter,
): (request: Request) => Promise<NextResponse> {
  return async (request: Request) => {
    try {
      assertSameOrigin(request);
      let session;
      try {
        session = await getAuthSession(request);
      } catch (err: unknown) {
        return await sessionFailureResponse(request, err);
      }
      await enforceRateLimit(limiter, session.user.id);
      return await handler(request, { user: session.user, factory: session.factory });
    } catch (err: unknown) {
      return toErrorResponse(err);
    }
  };
}

/**
 * The proxy only checks that a session cookie is present, so this is the one session lookup
 * per API call. A made-up cookie fails its signature check without a query. The signed-out limit
 * counts every call without a valid session, including one whose session was revoked.
 */
async function sessionFailureResponse(request: Request, err: unknown): Promise<NextResponse> {
  // Let Next's own control-flow errors (e.g. the build-time prerender bailout) through.
  unstable_rethrow(err);
  if (!(err instanceof AuthError && err.statusCode === StatusCodes.UNAUTHORIZED)) {
    // The session store could not be read. Keep the cookie: the session may be fine.
    console.error("[handleApiRoute] Session lookup failed:", err);
    return NextResponse.json(
      { error: "Service temporarily unavailable. Please try again." },
      { status: StatusCodes.SERVICE_UNAVAILABLE, headers: { "Retry-After": "5" } },
    );
  }
  await enforceRateLimit(anonymousLimiter, getClientIp(request));
  const response = NextResponse.json({ error: err.message }, { status: err.statusCode });
  // Clear the stale cookie so the next request is turned away by the proxy without a lookup.
  if (parseCookie(request.headers.get("cookie") ?? "")[SESSION_COOKIE_NAME]) {
    response.cookies.delete(SESSION_COOKIE_NAME);
  }
  return response;
}
