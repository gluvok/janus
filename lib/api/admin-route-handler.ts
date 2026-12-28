import "server-only";
import type { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { isAdminPassword } from "@/lib/auth";
import {
  adminPanelLimiter,
  adminPasswordFailureLimiter,
  assertNotBlocked,
  clearFailures,
  enforceRateLimit,
  getClientIp,
  recordFailure,
} from "@/lib/rate-limit";
import { ServiceError, toErrorResponse } from "./errors";
import { assertSameOrigin } from "./request";

/**
 * Wrapper for the onboarding panel's routes: there is no session, so each request carries
 * the panel password in its `x-admin-password` header. Each address gets 5 requests a minute,
 * and is blocked after repeated wrong passwords. A wrong password is a 403, because the browser
 * treats a 401 as an expired session and goes to the login page.
 */
export function handleAdminApiRoute(
  handler: (request: Request) => Promise<NextResponse>,
): (request: Request) => Promise<NextResponse> {
  return async (request: Request) => {
    try {
      assertSameOrigin(request);
      const ip = getClientIp(request);
      const [, used] = await Promise.all([
        enforceRateLimit(adminPanelLimiter, ip),
        assertNotBlocked(adminPasswordFailureLimiter, ip),
      ]);
      const passwordMatches = isAdminPassword(request.headers.get("x-admin-password"));
      if (passwordMatches) {
        if (used > 0) await clearFailures(adminPasswordFailureLimiter, ip);
      } else {
        await recordFailure(adminPasswordFailureLimiter, ip);
      }
      if (!passwordMatches) {
        throw new ServiceError("Wrong password. Check it and try again.", StatusCodes.FORBIDDEN);
      }
      return await handler(request);
    } catch (err: unknown) {
      return toErrorResponse(err);
    }
  };
}
