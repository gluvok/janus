import "server-only";
import type { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import {
  AuthError,
  authenticateCenter,
  getAuthSession,
  isAdminPassword,
  type AuthenticatedCenter,
} from "@/lib/auth";
import { hasRoleAccess } from "@/lib/rbac";
import {
  ADMIN_PASSWORD_FAILURES_ALLOWED,
  DEVICE_KEY_FAILURES_ALLOWED,
  type RateLimiter,
  adminPanelLimiter,
  adminPasswordFailureLimiter,
  assertNotBlocked,
  clearFailures,
  deviceKeyFailureLimiter,
  deviceLimiter,
  enforceRateLimit,
  getClientIp,
  recordFailure,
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
      const session = await getAuthSession(request);
      await enforceRateLimit(limiter, session.user.id);
      return await handler(request, { user: session.user, factory: session.factory });
    } catch (err: unknown) {
      return toErrorResponse(err);
    }
  };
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
      const ip = getClientIp(request);
      await assertNotBlocked(deviceKeyFailureLimiter, ip, DEVICE_KEY_FAILURES_ALLOWED);
      const center = await authenticateCenter(request).catch(async (err: unknown) => {
        // Only a wrong key counts: a failed lookup must not block every scale behind this address.
        if (err instanceof AuthError && err.statusCode === StatusCodes.UNAUTHORIZED) {
          await recordFailure(deviceKeyFailureLimiter, ip);
        }
        throw err;
      });
      await enforceRateLimit(deviceLimiter, center.id);
      return await handler(request, center);
    } catch (err: unknown) {
      return toErrorResponse(err);
    }
  };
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
      await assertNotBlocked(adminPasswordFailureLimiter, ip, ADMIN_PASSWORD_FAILURES_ALLOWED);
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
