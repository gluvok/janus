import "server-only";
import type { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { isAdminPassword } from "@/lib/auth";
import {
  adminPanelLimiter,
  adminPasswordFailureLimiter,
  checkWithFailureLimit,
  enforceRateLimit,
  getClientIp,
} from "@/lib/rate-limit";
import { ServiceError, toErrorResponse } from "./errors";
import { PRIVATE_NO_STORE } from "./key-route-handlers";
import { assertSameOrigin } from "./request";

/**
 * Wrapper for the onboarding panel's routes: there is no session, so each request carries
 * the panel password in its `x-admin-password` header. Each address gets 5 requests a minute,
 * and is blocked after repeated wrong passwords. A wrong password is a 403, because the browser
 * treats a 401 as an expired session and goes to the login page. Answers carry new keys and
 * passwords, so none may be cached.
 */
export function handleAdminApiRoute(
  handler: (request: Request) => Promise<NextResponse>,
): (request: Request) => Promise<NextResponse> {
  return async (request: Request) => {
    try {
      assertSameOrigin(request);
      const ip = getClientIp(request);
      await enforceRateLimit(adminPanelLimiter, ip);
      const passwordMatches = await checkWithFailureLimit(
        adminPasswordFailureLimiter,
        ip,
        async () => isAdminPassword(request.headers.get("x-admin-password")),
      );
      if (!passwordMatches) {
        throw new ServiceError("Wrong password. Check it and try again.", StatusCodes.FORBIDDEN);
      }
      const response = await handler(request);
      response.headers.set("Cache-Control", PRIVATE_NO_STORE);
      return response;
    } catch (err: unknown) {
      return toErrorResponse(err);
    }
  };
}
