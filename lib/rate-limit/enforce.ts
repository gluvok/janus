import "server-only";
import { RateLimiterRes } from "rate-limiter-flexible";
import { StatusCodes } from "http-status-codes";
import type { RateLimiter } from "./limiter";

export class RateLimitError extends Error {
  readonly statusCode = StatusCodes.TOO_MANY_REQUESTS;
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super(`Too many requests. Try again in ${retryAfterSeconds} seconds.`);
    this.name = "RateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function toRetryAfterSeconds(msBeforeNext: number): number {
  return Math.max(1, Math.ceil(msBeforeNext / 1000));
}

function reportUpstashFailure(err: unknown): void {
  console.error("[rate-limit] Upstash error, counting in memory:", err);
}

/** Spends one request for `key`; resolves to the wait in milliseconds if it was refused. */
async function consume(limiter: RateLimiter, key: string): Promise<number | null> {
  if (limiter.upstash) {
    try {
      const { success, reset } = await limiter.upstash.limit(key);
      return success ? null : reset - Date.now();
    } catch (err: unknown) {
      reportUpstashFailure(err);
    }
  }
  try {
    await limiter.memory.consume(key);
    return null;
  } catch (err: unknown) {
    if (err instanceof RateLimiterRes) return err.msBeforeNext;
    throw err;
  }
}

/** Reads how many requests `key` has used, without spending one. */
async function getUsage(
  limiter: RateLimiter,
  key: string,
): Promise<{ used: number; msBeforeNext: number }> {
  if (limiter.upstash) {
    try {
      const { limit, remaining, reset } = await limiter.upstash.getRemaining(key);
      return { used: limit - remaining, msBeforeNext: reset - Date.now() };
    } catch (err: unknown) {
      reportUpstashFailure(err);
    }
  }
  const res = await limiter.memory.get(key);
  return { used: res?.consumedPoints ?? 0, msBeforeNext: res?.msBeforeNext ?? 0 };
}

/** Spends one request for `key`; throws RateLimitError once the limit is reached. */
export async function enforceRateLimit(limiter: RateLimiter, key: string | number): Promise<void> {
  const waitMs = await consume(limiter, String(key));
  if (waitMs !== null) throw new RateLimitError(toRetryAfterSeconds(waitMs));
}

/** Throws RateLimitError if `key` has already used up its requests. */
export async function assertNotBlocked(limiter: RateLimiter, key: string): Promise<void> {
  const { used, msBeforeNext } = await getUsage(limiter, key);
  if (used >= limiter.memory.points) throw new RateLimitError(toRetryAfterSeconds(msBeforeNext));
}

/** Records one failure for `key`. Going past the limit is not an error here. */
export async function recordFailure(limiter: RateLimiter, key: string): Promise<void> {
  await consume(limiter, key);
}

/** Gives back the request spent for `key`. */
async function refund(limiter: RateLimiter, key: string): Promise<void> {
  if (limiter.upstash) {
    try {
      await limiter.upstash.limit(key, { rate: -1 });
      return;
    } catch (err: unknown) {
      reportUpstashFailure(err);
    }
  }
  await limiter.memory.reward(key);
}

/**
 * Forgets the failures recorded for `key`, once it gets the password or key right. If Upstash
 * can't, the request that this right answer spent is given back, so it never counts as a failure.
 */
export async function clearFailures(limiter: RateLimiter, key: string): Promise<void> {
  try {
    await limiter.upstash?.resetUsedTokens(key);
  } catch (err: unknown) {
    reportUpstashFailure(err);
    await refund(limiter, key);
  }
  await limiter.memory.delete(key);
}

/**
 * Runs a credential `check` for `key` behind a failure limit, and returns its result: false for
 * wrong credentials. Refused while `key` is blocked. Passing wipes the slate, and a check that
 * throws (e.g. a failed lookup) counts as no failure.
 */
export async function checkWithFailureLimit<T>(
  limiter: RateLimiter,
  key: string,
  check: () => Promise<T | false>,
): Promise<T | false> {
  // Counted before the check, so guesses sent at the same time can't all pass under the limit.
  await enforceRateLimit(limiter, key);
  let result: T | false;
  try {
    result = await check();
  } catch (err: unknown) {
    await refund(limiter, key);
    throw err;
  }
  if (result !== false) await clearFailures(limiter, key);
  return result;
}
