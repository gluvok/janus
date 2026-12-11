import { RateLimiterMemory } from "rate-limiter-flexible";
import { vi } from "vitest";

// Tests have no Upstash server: count every limit in this process's memory instead.
vi.mock("@/lib/rate-limit/limiter", () => ({
  limiter: (keyPrefix: string, points: number, duration: number, blockDuration = 0) => ({
    memory: new RateLimiterMemory({ keyPrefix, points, duration, blockDuration }),
    upstash: null,
  }),
}));
