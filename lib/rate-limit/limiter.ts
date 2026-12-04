import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { RateLimiterMemory } from "rate-limiter-flexible";

/**
 * Request limits. With UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN set, the counters
 * live in Upstash Redis, reached over HTTP, and are shared by every instance of the app.
 * Without them (local development and tests) they are counted in this process's memory. If
 * Upstash can't be reached, a limiter counts in memory until it is back, so an outage never
 * fails a request.
 */
const redis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? Redis.fromEnv({
        // Give up on the first failed or slow request, so an outage adds at most two seconds
        // before the memory fallback answers.
        retry: false,
        signal: () => AbortSignal.timeout(2000),
      })
    : null;

export interface RateLimiter {
  /** Counts in this process: the only store without Upstash, the stand-in when it is down. */
  memory: RateLimiterMemory;
  upstash: Pick<Ratelimit, "limit" | "getRemaining" | "resetUsedTokens"> | null;
}

/**
 * `blockDuration` applies to the in-memory counters only. Upstash's sliding window needs none:
 * a key at its limit stays there until its requests age out of the window.
 */
export function limiter(
  keyPrefix: string,
  points: number,
  duration: number,
  blockDuration = 0,
): RateLimiter {
  return {
    memory: new RateLimiterMemory({ keyPrefix, points, duration, blockDuration }),
    upstash: redis
      ? new Ratelimit({
          redis,
          prefix: `mesto:${keyPrefix}`,
          limiter: Ratelimit.slidingWindow(points, `${duration} s`),
        })
      : null,
  };
}
