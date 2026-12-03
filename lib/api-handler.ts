import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import type * as z from "zod";
import {
  AuthError,
  authenticateCenter,
  getAuthSession,
  type AuthenticatedCenter,
} from "@/lib/auth";
import { isAdminPassword } from "@/lib/admin-auth";
import { hasRoleAccess } from "@/lib/rbac";
import {
  ADMIN_PASSWORD_FAILURES_ALLOWED,
  DEVICE_KEY_FAILURES_ALLOWED,
  RateLimitError,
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
import type { User, UserRole } from "@/app/users/types";
import type { Factory } from "@/app/settings/types";

export interface ApiContext {
  user: User;
  factory: Factory;
}

export class ServiceError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}

/**
 * Reads a JSON body, or null when there is none. Only `application/json` is accepted: a
 * cross-site form can post text/plain with a cookie attached, but not JSON without a preflight.
 */
export async function parseJsonBody(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) return null;
  return request.json().catch(() => null);
}

/** Reads a multipart body; a request that isn't multipart is the caller's error (400). */
export async function parseFormData(request: Request): Promise<FormData> {
  const formData = await request.formData().catch(() => null);
  if (!formData) {
    throw new ServiceError("Expected multipart form data.", StatusCodes.BAD_REQUEST);
  }
  return formData;
}

export function requireRoles(context: ApiContext, allowedRoles: readonly UserRole[]): void {
  if (!hasRoleAccess(context.user.role, allowedRoles)) {
    throw new ServiceError("Forbidden", StatusCodes.FORBIDDEN);
  }
}

export function validationErrorResponse(error: z.ZodError): NextResponse {
  return NextResponse.json(
    { error: error.issues[0]?.message ?? "Validation failed" },
    { status: StatusCodes.BAD_REQUEST },
  );
}

export function toErrorResponse(err: unknown): NextResponse {
  if (err instanceof RateLimitError) {
    return rateLimitResponse(err);
  }
  const isKnown = err instanceof AuthError || err instanceof ServiceError;
  if (isKnown && err.statusCode < StatusCodes.INTERNAL_SERVER_ERROR) {
    return NextResponse.json({ error: err.message }, { status: err.statusCode });
  }
  console.error("[API Error]", err);
  return NextResponse.json(
    { error: "Internal Server Error" },
    { status: StatusCodes.INTERNAL_SERVER_ERROR },
  );
}

/** 429 with the same `{ error }` body as other errors, plus Retry-After in seconds. */
export function rateLimitResponse(err: RateLimitError): NextResponse {
  return NextResponse.json(
    { error: err.message },
    {
      status: err.statusCode,
      headers: { "Retry-After": String(err.retryAfterSeconds) },
    },
  );
}

/**
 * Standardized higher-order wrapper for API route handlers.
 * Verifies the caller's session cookie server-side, injects verified ApiContext,
 * spends one request from `limiter` for the signed-in user, and ensures 500 errors never
 * leak internal stack or database details. The limiter is required, so every route picks
 * its own limit (see lib/rate-limit.ts).
 */
export function handleApiRoute(
  handler: (request: Request, context: ApiContext) => Promise<NextResponse>,
  limiter: RateLimiter,
): (request: Request) => Promise<NextResponse> {
  return async (request: Request) => {
    try {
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
        if (err instanceof AuthError) await recordFailure(deviceKeyFailureLimiter, ip);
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
