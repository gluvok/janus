import { RateLimiterMemory } from "rate-limiter-flexible";
import type { RateLimiter } from "../../lib/rate-limit/limiter.ts";

/** A limiter with no Upstash side, counting only in this process's memory. */
export const memoryLimiter = (
  keyPrefix: string,
  points: number,
  duration: number,
  blockDuration = 0,
): RateLimiter => ({
  memory: new RateLimiterMemory({ keyPrefix, points, duration, blockDuration }),
  upstash: null,
});
