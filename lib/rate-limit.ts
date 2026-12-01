import { RateLimiterMemory, RateLimiterRes, type RateLimiterAbstract } from "rate-limiter-flexible";
import { StatusCodes } from "http-status-codes";

/**
 * Request limits, counted in this server process's memory. Counters reset when the server
 * restarts, and each instance counts on its own if the app runs on several.
 */

const FIFTEEN_MINUTES = 15 * 60;

/** Wrong usernames or passwords for one username from one address. */
export const LOGIN_FAILURES_ALLOWED = 5;
export const loginFailureLimiter = new RateLimiterMemory({
  keyPrefix: "login_fail",
  points: LOGIN_FAILURES_ALLOWED,
  duration: FIFTEEN_MINUTES,
  blockDuration: FIFTEEN_MINUTES,
});

/** Every login attempt from one address, right or wrong. */
export const loginAttemptLimiter = new RateLimiterMemory({
  keyPrefix: "login_ip",
  points: 30,
  duration: FIFTEEN_MINUTES,
});

/** Readings posted by one center's weighbridge. */
export const deviceLimiter = new RateLimiterMemory({
  keyPrefix: "device",
  points: 120,
  duration: 60,
});

/** Signed-in reads (GET) per user. */
export const readLimiter = new RateLimiterMemory({
  keyPrefix: "read",
  points: 300,
  duration: 60,
});

/** Signed-in writes (add, void, correct, edit) per user. */
export const writeLimiter = new RateLimiterMemory({
  keyPrefix: "write",
  points: 60,
  duration: 60,
});

/** Support messages per user. */
export const supportLimiter = new RateLimiterMemory({
  keyPrefix: "support",
  points: 5,
  duration: 60 * 60,
});

export class RateLimitError extends Error {
  readonly statusCode = StatusCodes.TOO_MANY_REQUESTS;

  constructor(public readonly retryAfterSeconds: number) {
    super(`Too many requests. Try again in ${retryAfterSeconds} seconds.`);
    this.name = "RateLimitError";
  }
}

function toRetryAfterSeconds(msBeforeNext: number): number {
  return Math.max(1, Math.ceil(msBeforeNext / 1000));
}

/** Spends one request for `key`; throws RateLimitError once the limit is reached. */
export async function enforceRateLimit(
  limiter: RateLimiterAbstract,
  key: string | number,
): Promise<void> {
  try {
    await limiter.consume(String(key));
  } catch (err: unknown) {
    if (err instanceof RateLimiterRes) {
      throw new RateLimitError(toRetryAfterSeconds(err.msBeforeNext));
    }
    throw err;
  }
}

/** Throws RateLimitError if `key` has already used up `points` without spending another. */
export async function assertNotBlocked(
  limiter: RateLimiterAbstract,
  key: string,
  points: number,
): Promise<void> {
  const res = await limiter.get(key);
  if (res && res.consumedPoints >= points) {
    throw new RateLimitError(toRetryAfterSeconds(res.msBeforeNext));
  }
}

/** Records one failure for `key`. Going past the limit only extends the block. */
export async function recordFailure(limiter: RateLimiterAbstract, key: string): Promise<void> {
  await limiter.consume(key).catch((err: unknown) => {
    if (!(err instanceof RateLimiterRes)) throw err;
  });
}

/** The caller's address as the proxy in front of the app reports it. */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}
