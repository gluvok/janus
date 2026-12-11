import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { RateLimiterMemory } from "rate-limiter-flexible";
import { env } from "@/env";

/**
 * Request limits. The counters live in Upstash Redis, reached over HTTP, and are shared by
 * every instance of the app. If Upstash can't be reached, a limiter counts in memory until it
 * is back, so an outage never fails a request.
 */
const redis = new Redis({
  url: env.UPSTASH_REDIS_REST_URL,
  token: env.UPSTASH_REDIS_REST_TOKEN,
  // Give up on the first failed or slow request, so an outage adds at most two seconds before
  // the memory fallback answers.
  retry: false,
  signal: () => AbortSignal.timeout(2000),
});

export interface RateLimiter {
  /** Counts in this process: the stand-in while Upstash is down. */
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
    upstash: new Ratelimit({
      redis,
      prefix: `mesto:${keyPrefix}`,
      limiter: Ratelimit.slidingWindow(points, `${duration} s`),
    }),
  };
}
