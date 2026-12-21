import "server-only";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { parseCookie } from "cookie";
import {
  AuthError,
  SESSION_COOKIE_NAME,
  authenticateCenter,
  authenticateFactory,
  getAuthSession,
  isAdminPassword,
  type AuthenticatedCenter,
  type AuthenticatedFactory,
} from "@/lib/auth";
import { hasRoleAccess } from "@/lib/rbac";
import {
  RateLimitError,
  type RateLimiter,
  adminPanelLimiter,
  anonymousLimiter,
  adminPasswordFailureLimiter,
  assertNotBlocked,
  clearFailures,
  deviceKeyFailureLimiter,
  deviceLimiter,
  enforceRateLimit,
  factoryKeyFailureLimiter,
  getClientIp,
  recordFailure,
} from "@/lib/rate-limit";
import type { User, UserRole } from "@/lib/schemas/users";
import type { Factory } from "@/lib/schemas/factory";
import { ServiceError, rateLimitResponse, toErrorResponse } from "./errors";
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
 * Wraps an API route handler: rejects cross-origin writes, verifies the caller's session
 * cookie, passes the signed-in user and factory to the handler, spends one request from `limiter` for that user, and
 * keeps 500 errors from leaking stack traces or database details. The limiter is required, so every route picks
 * its own limit (see lib/rate-limit/limiters.ts).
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
 * per API call. A missing or revoked session counts against the signed-out limit, so a made-up
 * cookie can't be used to hammer the session table.
 */
async function sessionFailureResponse(request: Request, err: unknown): Promise<NextResponse> {
  if (!(err instanceof AuthError && err.statusCode === StatusCodes.UNAUTHORIZED)) {
    // The session store could not be read. Keep the cookie: the session may be fine.
    console.error("[handleApiRoute] Session lookup failed:", err);
    return NextResponse.json(
      { error: "Service temporarily unavailable. Please try again." },
      { status: StatusCodes.SERVICE_UNAVAILABLE, headers: { "Retry-After": "5" } },
    );
  }
  try {
    await enforceRateLimit(anonymousLimiter, getClientIp(request));
  } catch (limitErr: unknown) {
    if (limitErr instanceof RateLimitError) return rateLimitResponse(limitErr);
    throw limitErr;
  }
  const response = NextResponse.json({ error: err.message }, { status: err.statusCode });
  // Clear the stale cookie so the next request is turned away by the proxy without a lookup.
  if (parseCookie(request.headers.get("cookie") ?? "")[SESSION_COOKIE_NAME]) {
    response.cookies.delete(SESSION_COOKIE_NAME);
  }
  return response;
}

/**
 * Wrapper for hardware (device) routes: authenticates the center via its `x-api-key`
 * header instead of a session cookie, limits each center's request rate, blocks an address
 * after repeated wrong keys, and uses the same error envelope as handleApiRoute.
 */
export function handleDeviceApiRoute(
  handler: (request: Request, center: AuthenticatedCenter) => Promise<NextResponse>,
): (request: Request) => Promise<NextResponse> {
  return async (request: Request) => {
    try {
      const center = await authenticateByKey(request, authenticateCenter, deviceKeyFailureLimiter);
      await enforceRateLimit(deviceLimiter, center.id);
      return await handler(request, center);
    } catch (err: unknown) {
      return toErrorResponse(err);
    }
  };
}

/**
 * Wrapper for a factory's own systems reading its records: authenticates the factory via its
 * `x-api-key` header, limits each factory's request rate with `limiter`, blocks an address after
 * repeated wrong keys, and uses the same error envelope as handleApiRoute. There is no
 * same-origin check: the callers are servers, not browsers.
 */
export function handleFactoryApiRoute(
  handler: (request: Request, factory: AuthenticatedFactory) => Promise<NextResponse>,
  limiter: RateLimiter,
): (request: Request) => Promise<NextResponse> {
  return async (request: Request) => {
    try {
      const factory = await authenticateByKey(
        request,
        authenticateFactory,
        factoryKeyFailureLimiter,
      );
      await enforceRateLimit(limiter, factory.id);
      return withFactoryApiHeaders(await handler(request, factory));
    } catch (err: unknown) {
      return withFactoryApiHeaders(await withErrorCode(toErrorResponse(err)));
    }
  };
}

/** A machine-readable name for each error status, so callers needn't match on message text. */
const ERROR_CODES: Partial<Record<number, string>> = {
  [StatusCodes.BAD_REQUEST]: "invalid_parameter",
  [StatusCodes.UNAUTHORIZED]: "unauthorized",
  [StatusCodes.TOO_MANY_REQUESTS]: "rate_limited",
  [StatusCodes.INTERNAL_SERVER_ERROR]: "internal_error",
};

/** Adds `code` to the usual `{ error }` body, keeping its status and headers. */
async function withErrorCode(response: NextResponse): Promise<NextResponse> {
  const body = (await response.json()) as { error: string };
  return NextResponse.json(
    { error: body.error, code: ERROR_CODES[response.status] ?? "error" },
    { status: response.status, headers: response.headers },
  );
}

/** Records differ per factory and change often: no cache may keep them. */
function withFactoryApiHeaders(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "private, no-store");
  if (response.status === StatusCodes.UNAUTHORIZED) {
    response.headers.set("WWW-Authenticate", 'ApiKey header="x-api-key"');
  }
  return response;
}

/** Checks an `x-api-key` with `authenticate`, blocking the address after repeated wrong keys. */
async function authenticateByKey<T>(
  request: Request,
  authenticate: (request: Request) => Promise<T>,
  failureLimiter: RateLimiter,
): Promise<T> {
  const ip = getClientIp(request);
  await assertNotBlocked(failureLimiter, ip);
  return authenticate(request).catch(async (err: unknown) => {
    // Only a wrong key counts: a failed lookup must not block every caller behind this address.
    if (err instanceof AuthError && err.statusCode === StatusCodes.UNAUTHORIZED) {
      await recordFailure(failureLimiter, ip);
    }
    throw err;
  });
}

/**
 * Wrapper for the onboarding panel's routes: there is no session, so each request carries
 * the panel password in its `x-admin-password` header. Each address gets 5 requests a minute,
 * and is blocked after repeated wrong passwords. A wrong password is a 403, because the browser treats a 401 as
 * an expired session and goes to the login page.
 */
export function handleAdminApiRoute(
  handler: (request: Request) => Promise<NextResponse>,
): (request: Request) => Promise<NextResponse> {
  return async (request: Request) => {
    try {
      assertSameOrigin(request);
      const ip = getClientIp(request);
      await enforceRateLimit(adminPanelLimiter, ip);
      await assertNotBlocked(adminPasswordFailureLimiter, ip);
      if (!isAdminPassword(request.headers.get("x-admin-password"))) {
        await recordFailure(adminPasswordFailureLimiter, ip);
        throw new ServiceError("Wrong password.", StatusCodes.FORBIDDEN);
      }
      await clearFailures(adminPasswordFailureLimiter, ip);
      return await handler(request);
    } catch (err: unknown) {
      return toErrorResponse(err);
    }
  };
}
