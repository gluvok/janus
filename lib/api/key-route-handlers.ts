import "server-only";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import {
  AuthError,
  apiKeyDigest,
  authenticateCenter,
  authenticateFactory,
  type AuthenticatedCenter,
  type AuthenticatedFactory,
} from "@/lib/auth";
import {
  type RateLimiter,
  assertNotBlocked,
  deviceAddressFailureLimiter,
  deviceKeyFailureLimiter,
  deviceLimiter,
  enforceRateLimit,
  factoryAddressFailureLimiter,
  factoryKeyFailureLimiter,
  getClientIp,
  recordFailure,
} from "@/lib/rate-limit";
import { describeError, toErrorResponse } from "./errors";

/**
 * Checks an `x-api-key` with `authenticate`. A wrong key used again and again is blocked for its
 * address, and so is an address that has sent far too many wrong keys. A blocked key no longer
 * counts against its address, or one device with a wrong key would block every other one there.
 */
async function authenticateByKey<T>(
  request: Request,
  authenticate: (request: Request) => Promise<T>,
  keyFailureLimiter: RateLimiter,
  addressFailureLimiter: RateLimiter,
): Promise<T> {
  const ip = getClientIp(request);
  const ipAndKey = `${ip}|${apiKeyDigest(request) ?? "malformed"}`;
  await Promise.all([
    assertNotBlocked(keyFailureLimiter, ipAndKey),
    assertNotBlocked(addressFailureLimiter, ip),
  ]);
  return authenticate(request).catch(async (err: unknown) => {
    // Only a wrong key counts: a failed lookup must not block every caller behind this address.
    if (err instanceof AuthError) {
      await Promise.all([
        recordFailure(keyFailureLimiter, ipAndKey),
        recordFailure(addressFailureLimiter, ip),
      ]);
    }
    throw err;
  });
}

/**
 * Wrapper for hardware (device) routes: authenticates the center by its `x-api-key` header
 * instead of a session cookie, limits each center's request rate, and uses the same error
 * envelope as handleApiRoute.
 */
export function handleDeviceApiRoute(
  handler: (request: Request, center: AuthenticatedCenter) => Promise<NextResponse>,
): (request: Request) => Promise<NextResponse> {
  return async (request: Request) => {
    try {
      const center = await authenticateByKey(
        request,
        authenticateCenter,
        deviceKeyFailureLimiter,
        deviceAddressFailureLimiter,
      );
      await enforceRateLimit(deviceLimiter, center.id);
      return await handler(request, center);
    } catch (err: unknown) {
      return toErrorResponse(err);
    }
  };
}

/** Records differ per factory and change often, and API keys are secrets: no cache may keep them. */
export const PRIVATE_NO_STORE = "private, no-store";

/** A machine-readable name for each error status, so callers needn't match on message text. */
const ERROR_CODES: Partial<Record<number, string>> = {
  [StatusCodes.BAD_REQUEST]: "invalid_parameter",
  [StatusCodes.UNAUTHORIZED]: "unauthorized",
  [StatusCodes.TOO_MANY_REQUESTS]: "rate_limited",
  [StatusCodes.INTERNAL_SERVER_ERROR]: "internal_error",
};

function withFactoryApiHeaders(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", PRIVATE_NO_STORE);
  if (response.status === StatusCodes.UNAUTHORIZED) {
    response.headers.set("WWW-Authenticate", 'ApiKey header="x-api-key"');
  }
  return response;
}

/**
 * Wrapper for a factory's own systems reading its records: authenticates the factory by its
 * `x-api-key` header and limits each factory's request rate with `limiter`. Errors also carry a
 * `code`. There is no same-origin check: the callers are servers, not browsers.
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
        factoryAddressFailureLimiter,
      );
      await enforceRateLimit(limiter, factory.id);
      return withFactoryApiHeaders(await handler(request, factory));
    } catch (err: unknown) {
      const { status, message, headers } = describeError(err);
      return withFactoryApiHeaders(
        NextResponse.json(
          { error: message, code: ERROR_CODES[status] ?? "error" },
          { status, headers },
        ),
      );
    }
  };
}
