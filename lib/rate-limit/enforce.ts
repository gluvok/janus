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

/** Throws RateLimitError if `key` has already used up its requests; returns prior failure count. */
export async function assertNotBlocked(limiter: RateLimiter, key: string): Promise<number> {
  const { used, msBeforeNext } = await getUsage(limiter, key);
  if (used >= limiter.memory.points) throw new RateLimitError(toRetryAfterSeconds(msBeforeNext));
  return used;
}

/** Records one failure for `key`. Going past the limit is not an error here. */
export async function recordFailure(limiter: RateLimiter, key: string): Promise<void> {
  await consume(limiter, key);
}

/** Forgets the failures recorded for `key`, once it gets the password or key right. */
export async function clearFailures(limiter: RateLimiter, key: string): Promise<void> {
  await limiter.memory.delete(key);
  await limiter.upstash?.resetUsedTokens(key).catch(reportUpstashFailure);
}

/**
 * Runs a credential `check` for `key` behind a failure limit: refused while `key` is blocked,
 * a failure recorded when the check fails, and the slate wiped when it passes.
 */
export async function checkWithFailureLimit(
  limiter: RateLimiter,
  key: string,
  check: () => Promise<boolean> | boolean,
): Promise<boolean> {
  const used = await assertNotBlocked(limiter, key);
  const ok = await check();
  if (ok) {
    if (used > 0) await clearFailures(limiter, key);
  } else {
    await recordFailure(limiter, key);
  }
  return ok;
}
