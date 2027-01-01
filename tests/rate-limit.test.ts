import { expect, test, vi } from "vitest";
import * as rateLimits from "../lib/rate-limit/index.ts";
import {
  RateLimitError,
  type RateLimiter,
  assertNotBlocked,
  checkWithFailureLimit,
  clearFailures,
  enforceRateLimit,
  getClientIp,
  recordFailure,
} from "../lib/rate-limit/index.ts";
import { memoryLimiter } from "./helpers/memory-limiter.ts";

test("a key past its budget is refused with a retry time; other keys keep theirs", async () => {
  const limiter = memoryLimiter("test", 2, 60);
  await enforceRateLimit(limiter, "u1");
  await enforceRateLimit(limiter, "u1");
  await expect(enforceRateLimit(limiter, "u1")).rejects.toSatisfy(
    (error) =>
      error instanceof RateLimitError && error.statusCode === 429 && error.retryAfterSeconds > 0,
  );
  await expect(enforceRateLimit(limiter, "u2")).resolves.toBeUndefined();
});

test("failures block a key until they are cleared", async () => {
  const failures = memoryLimiter("test_fail", 2, 60, 60);
  await expect(assertNotBlocked(failures, "k")).resolves.toBeUndefined();
  await recordFailure(failures, "k");
  await recordFailure(failures, "k");
  await expect(assertNotBlocked(failures, "k")).rejects.toBeInstanceOf(RateLimitError);
  // Past the limit, recording more failures doesn’t throw.
  await recordFailure(failures, "k");
  await clearFailures(failures, "k");
  await expect(assertNotBlocked(failures, "k")).resolves.toBeUndefined();
});

test("guesses sent all at once can't get past the failure limit", async () => {
  const failures = memoryLimiter("test_parallel", 5, 60, 60);
  const check = vi.fn(async () => false as const);

  const results = await Promise.allSettled(
    Array.from({ length: 30 }, () => checkWithFailureLimit(failures, "k", check)),
  );

  expect(check).toHaveBeenCalledTimes(5);
  expect(results.filter((r) => r.status === "rejected")).toHaveLength(25);
});

test("a passed check returns its result and wipes the failures before it", async () => {
  const failures = memoryLimiter("test_pass", 2, 60, 60);
  for (let i = 0; i < 3; i++) {
    expect(await checkWithFailureLimit(failures, "k", async () => false as const)).toBe(false);
    expect(await checkWithFailureLimit(failures, "k", async () => ({ id: 7 }))).toEqual({ id: 7 });
  }
});

test("a check that could not run counts as no failure, and keeps the ones before it", async () => {
  const failures = memoryLimiter("test_outage", 2, 60, 60);
  const outage = async () => {
    throw new Error("database down");
  };
  await checkWithFailureLimit(failures, "k", async () => false as const);
  for (let i = 0; i < 5; i++) {
    await expect(checkWithFailureLimit(failures, "k", outage)).rejects.toThrow("database down");
  }
  await checkWithFailureLimit(failures, "k", async () => false as const);
  await expect(checkWithFailureLimit(failures, "k", outage)).rejects.toBeInstanceOf(RateLimitError);

  const shared = upstashLimiter({ limit: 2, remaining: 1, reset: Date.now() + 30_000 });
  await expect(checkWithFailureLimit(shared, "k", outage)).rejects.toThrow("database down");
  expect(shared.upstash.limit).toHaveBeenLastCalledWith("k", { rate: -1 });
});

test("right passwords never use up the failure limit, even when Upstash can't reset it", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  let used = 0;
  const failures: RateLimiter = {
    ...memoryLimiter("test_reset_down", 2, 60, 60),
    upstash: {
      limit: async (_key: string, { rate = 1 } = {}) => {
        const success = rate < 0 || used < 2;
        if (success) used += rate;
        const reset = Date.now() + 30_000;
        return { success, limit: 2, remaining: 2 - used, reset, pending: Promise.resolve() };
      },
      getRemaining: async () => ({ limit: 2, remaining: 2 - used, reset: Date.now() + 30_000 }),
      resetUsedTokens: async () => {
        throw new Error("timed out");
      },
    },
  };

  await checkWithFailureLimit(failures, "k", async () => false as const);
  for (let i = 0; i < 5; i++) {
    expect(await checkWithFailureLimit(failures, "k", async () => true as const)).toBe(true);
  }
  // The wrong password before them still counts.
  expect(used).toBe(1);
  expect(await failures.memory.get("k")).toBeNull();
});

test("a right password leaves nothing behind in memory while Upstash is down", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const down = upstashLimiter(new Error("fetch failed"));
  down.upstash.resetUsedTokens.mockRejectedValue(new Error("fetch failed"));

  expect(await checkWithFailureLimit(down, "k", async () => true as const)).toBe(true);

  expect(await down.memory.get("k")).toBeNull();
});

test("the client address is the platform's x-real-ip, else the last forwarded hop", () => {
  const ipRequest = (headers: Record<string, string>) =>
    new Request("http://localhost/api", { headers });
  // The first x-forwarded-for entry is whatever the client sent; the last is the hop our own
  // proxy appended, so a forged entry can't pick the rate-limit key.
  expect(getClientIp(ipRequest({ "x-forwarded-for": "1.2.3.4, 203.0.113.5" }))).toBe("203.0.113.5");
  expect(getClientIp(ipRequest({ "x-real-ip": "198.51.100.7" }))).toBe("198.51.100.7");
  // x-real-ip is set by the platform itself, so it wins over the forwarded list.
  expect(
    getClientIp(ipRequest({ "x-real-ip": "198.51.100.7", "x-forwarded-for": "1.2.3.4" })),
  ).toBe("198.51.100.7");
  expect(getClientIp(ipRequest({}))).toBe("unknown");
});

// The agreed limits: [limiter, requests, window in seconds, block in seconds].
test("agreed limits", () => {
  const MIN = 60;
  const expected: Array<[RateLimiter, number, number, number]> = [
    [rateLimits.deviceLimiter, 20, MIN, 0],
    [rateLimits.deviceKeyFailureLimiter, 10, 15 * MIN, 15 * MIN],
    [rateLimits.deviceAddressFailureLimiter, 200, 15 * MIN, 15 * MIN],
    [rateLimits.manualEntryCreateLimiter, 5, MIN, 0],
    [rateLimits.manualWeighmentCreateLimiter, 5, MIN, 0],
    [rateLimits.voidLimiter, 5, MIN, 0],
    [rateLimits.plateCorrectionLimiter, 5, MIN, 0],
    [rateLimits.centerUpdateLimiter, 5, MIN, 0],
    [rateLimits.centerKeyRegenerateLimiter, 10, 10 * MIN, 0],
    [rateLimits.factoryUpdateLimiter, 5, 10 * MIN, 0],
    [rateLimits.factoryKeyRegenerateLimiter, 3, 10 * MIN, 0],
    [rateLimits.userWriteLimiter, 10, MIN, 0],
    [rateLimits.accountUpdateLimiter, 5, 15 * MIN, 0],
    [rateLimits.accountPasswordFailureLimiter, 5, 15 * MIN, 15 * MIN],
    [rateLimits.supportLimiter, 5, 60 * MIN, 0],
    [rateLimits.dashboardReadLimiter, 10, MIN, 0],
    [rateLimits.accountReadLimiter, 30, MIN, 0],
    [rateLimits.factoryReadLimiter, 10, MIN, 0],
    [rateLimits.anonymousLimiter, 30, MIN, 0],
    [rateLimits.loginFailureLimiter, 5, 15 * MIN, 15 * MIN],
    [rateLimits.loginAttemptLimiter, 30, 15 * MIN, 0],
    [rateLimits.logoutLimiter, 30, 15 * MIN, 0],
    [rateLimits.factoryApiLimiter, 60, MIN, 0],
    [rateLimits.factoryKeyFailureLimiter, 10, 15 * MIN, 15 * MIN],
    [rateLimits.factoryAddressFailureLimiter, 200, 15 * MIN, 15 * MIN],
    [rateLimits.adminPanelLimiter, 5, MIN, 0],
    [rateLimits.adminPasswordFailureLimiter, 5, 15 * MIN, 15 * MIN],
    [rateLimits.healthCheckLimiter, 6, MIN, 0],
    ...Object.values(rateLimits.tableReadLimiters).map(
      (l): [RateLimiter, number, number, number] => [l, 30, MIN, 0],
    ),
  ];
  for (const [{ memory: l }, points, duration, blockDuration] of expected) {
    expect(l.points, l.keyPrefix).toBe(points);
    expect(l.duration, l.keyPrefix).toBe(duration);
    expect(l.blockDuration, l.keyPrefix).toBe(blockDuration);
  }
  // Every exported limiter is pinned above, and limiters share one process, so each needs
  // its own key space.
  const all = Object.values(rateLimits).flatMap((v): RateLimiter[] =>
    typeof v !== "object" ? [] : "memory" in v ? [v] : Object.values(v),
  );
  expect(all).toHaveLength(expected.length);
  const prefixes = all.map((l) => l.memory.keyPrefix);
  expect(new Set(prefixes).size, `duplicate prefix in ${prefixes}`).toBe(prefixes.length);
  expect(Object.keys(rateLimits.tableReadLimiters)).toHaveLength(8);
});

/** A limiter whose Upstash side answers with `usage`, or fails when given an Error. */
function upstashLimiter(
  usage: { limit: number; remaining: number; reset: number } | Error,
  points = 2,
) {
  const answer = vi.fn(async (_key: string, _options?: { rate?: number }) => {
    if (usage instanceof Error) throw usage;
    return { ...usage, success: usage.remaining > 0, pending: Promise.resolve() };
  });
  return {
    ...memoryLimiter("test_upstash", points, 60),
    upstash: { limit: answer, getRemaining: answer, resetUsedTokens: vi.fn(async () => {}) },
  };
}

test("an Upstash refusal is reported with its reset time and never counted in memory", async () => {
  const refused = upstashLimiter({ limit: 2, remaining: 0, reset: Date.now() + 30_000 });

  await expect(enforceRateLimit(refused, "u1")).rejects.toMatchObject({
    name: "RateLimitError",
    retryAfterSeconds: 30,
  });
  await expect(assertNotBlocked(refused, "u1")).rejects.toBeInstanceOf(RateLimitError);
  await expect(recordFailure(refused, "u1")).resolves.toBeUndefined();
  await clearFailures(refused, "u1");
  expect(refused.upstash.resetUsedTokens).toHaveBeenCalledWith("u1");
  expect(await refused.memory.get("u1")).toBeNull();

  const usage = { limit: 5, remaining: 2, reset: Date.now() + 30_000 };
  const allowed = upstashLimiter(usage, 5);
  await expect(enforceRateLimit(allowed, "u1")).resolves.toBeUndefined();
  // Three of five used: blocked at a threshold of three, not at five.
  await expect(assertNotBlocked(allowed, "u1")).resolves.toBeUndefined();
  await expect(assertNotBlocked(upstashLimiter(usage, 3), "u1")).rejects.toBeInstanceOf(
    RateLimitError,
  );
});

test("an Upstash outage falls back to the in-memory counters", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const down = upstashLimiter(new Error("fetch failed"));

  await assertNotBlocked(down, "u1");
  await enforceRateLimit(down, "u1");
  await recordFailure(down, "u1");
  await expect(enforceRateLimit(down, "u1")).rejects.toBeInstanceOf(RateLimitError);
  await expect(assertNotBlocked(down, "u1")).rejects.toBeInstanceOf(RateLimitError);
  expect(down.upstash.limit).toHaveBeenCalledTimes(5);
  expect(logged).toHaveBeenCalled();
});
