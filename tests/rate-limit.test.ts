import assert from "node:assert/strict";
import { RateLimiterMemory } from "rate-limiter-flexible";
import { expect, test, vi } from "vitest";
import * as rateLimits from "../lib/rate-limit/index.ts";
import {
  RateLimitError,
  type RateLimiter,
  assertNotBlocked,
  clearFailures,
  enforceRateLimit,
  getClientIp,
  recordFailure,
} from "../lib/rate-limit/index.ts";

const memoryLimiter = (options: ConstructorParameters<typeof RateLimiterMemory>[0]) => ({
  memory: new RateLimiterMemory(options),
  upstash: null,
});

test("in-memory limiting, blocking and client address parsing", async () => {
  const limiter = memoryLimiter({ keyPrefix: "test", points: 2, duration: 60 });
  await enforceRateLimit(limiter, "u1");
  await enforceRateLimit(limiter, "u1");
  await assert.rejects(enforceRateLimit(limiter, "u1"), (err: unknown) => {
    assert.ok(err instanceof RateLimitError);
    assert.equal(err.statusCode, 429);
    assert.ok(err.retryAfterSeconds > 0);
    return true;
  });
  // Other keys have their own budget.
  await enforceRateLimit(limiter, "u2");

  const failures = memoryLimiter({
    keyPrefix: "test_fail",
    points: 2,
    duration: 60,
    blockDuration: 60,
  });
  await assertNotBlocked(failures, "k", 2);
  await recordFailure(failures, "k");
  await recordFailure(failures, "k");
  await assert.rejects(assertNotBlocked(failures, "k", 2), RateLimitError);
  // Past the limit, recording more failures doesn't throw.
  await recordFailure(failures, "k");
  await clearFailures(failures, "k");
  await assertNotBlocked(failures, "k", 2);

  const ipRequest = (headers: Record<string, string>) =>
    new Request("http://localhost/api", { headers });
  // The first x-forwarded-for entry is whatever the client sent; the last is the hop our own
  // proxy appended, so a forged entry can't pick the rate-limit key.
  assert.equal(
    getClientIp(ipRequest({ "x-forwarded-for": "1.2.3.4, 203.0.113.5" })),
    "203.0.113.5",
  );
  assert.equal(getClientIp(ipRequest({ "x-real-ip": "198.51.100.7" })), "198.51.100.7");
  // x-real-ip is set by the platform itself, so it wins over the forwarded list.
  assert.equal(
    getClientIp(ipRequest({ "x-real-ip": "198.51.100.7", "x-forwarded-for": "1.2.3.4" })),
    "198.51.100.7",
  );
  assert.equal(getClientIp(ipRequest({})), "unknown");
});

// The agreed limits: [limiter, requests, window in seconds, block in seconds].
test("agreed limits", () => {
  const MIN = 60;
  const expected: Array<[RateLimiter, number, number, number]> = [
    [rateLimits.deviceLimiter, 20, MIN, 0],
    [rateLimits.deviceKeyFailureLimiter, 10, 15 * MIN, 15 * MIN],
    [rateLimits.manualEntryCreateLimiter, 5, MIN, 0],
    [rateLimits.manualWeighmentCreateLimiter, 5, MIN, 0],
    [rateLimits.voidLimiter, 5, MIN, 0],
    [rateLimits.plateCorrectionLimiter, 5, MIN, 0],
    [rateLimits.centerUpdateLimiter, 5, MIN, 0],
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
    [rateLimits.adminPanelLimiter, 5, MIN, 0],
    [rateLimits.adminPasswordFailureLimiter, 5, 15 * MIN, 15 * MIN],
    [rateLimits.healthCheckLimiter, 6, MIN, 0],
    ...Object.values(rateLimits.tableReadLimiters).map(
      (l): [RateLimiter, number, number, number] => [l, 30, MIN, 0],
    ),
  ];
  for (const [{ memory: l }, points, duration, blockDuration] of expected) {
    assert.equal(l.points, points, l.keyPrefix);
    assert.equal(l.duration, duration, l.keyPrefix);
    assert.equal(l.blockDuration, blockDuration, l.keyPrefix);
  }
  // Every exported limiter is pinned above, and limiters share one process, so each needs
  // its own key space.
  const all = Object.values(rateLimits).flatMap((v): RateLimiter[] =>
    typeof v !== "object" ? [] : "memory" in v ? [v] : Object.values(v),
  );
  assert.equal(all.length, expected.length);
  const prefixes = all.map((l) => l.memory.keyPrefix);
  assert.equal(new Set(prefixes).size, prefixes.length, `duplicate prefix in ${prefixes}`);
  assert.equal(Object.keys(rateLimits.tableReadLimiters).length, 8);
});

/** A limiter whose Upstash side answers with `usage`, or fails when given an Error. */
function upstashLimiter(usage: { limit: number; remaining: number; reset: number } | Error) {
  const answer = vi.fn(async () => {
    if (usage instanceof Error) throw usage;
    return { ...usage, success: usage.remaining > 0, pending: Promise.resolve() };
  });
  return {
    memory: new RateLimiterMemory({ keyPrefix: "test_upstash", points: 2, duration: 60 }),
    upstash: { limit: answer, getRemaining: answer, resetUsedTokens: vi.fn(async () => {}) },
  };
}

test("an Upstash refusal is reported with its reset time and never counted in memory", async () => {
  const refused = upstashLimiter({ limit: 2, remaining: 0, reset: Date.now() + 30_000 });

  await expect(enforceRateLimit(refused, "u1")).rejects.toMatchObject({
    name: "RateLimitError",
    retryAfterSeconds: 30,
  });
  await expect(assertNotBlocked(refused, "u1", 2)).rejects.toBeInstanceOf(RateLimitError);
  await expect(recordFailure(refused, "u1")).resolves.toBeUndefined();
  await clearFailures(refused, "u1");
  expect(refused.upstash.resetUsedTokens).toHaveBeenCalledWith("u1");
  expect(await refused.memory.get("u1")).toBeNull();

  const allowed = upstashLimiter({ limit: 5, remaining: 2, reset: Date.now() + 30_000 });
  await expect(enforceRateLimit(allowed, "u1")).resolves.toBeUndefined();
  // Three of five used: blocked at a threshold of three, not at five.
  await expect(assertNotBlocked(allowed, "u1", 5)).resolves.toBeUndefined();
  await expect(assertNotBlocked(allowed, "u1", 3)).rejects.toBeInstanceOf(RateLimitError);
});

test("an Upstash outage falls back to the in-memory counters", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const down = upstashLimiter(new Error("fetch failed"));

  await assertNotBlocked(down, "u1", 2);
  await enforceRateLimit(down, "u1");
  await recordFailure(down, "u1");
  await expect(enforceRateLimit(down, "u1")).rejects.toBeInstanceOf(RateLimitError);
  await expect(assertNotBlocked(down, "u1", 2)).rejects.toBeInstanceOf(RateLimitError);
  expect(down.upstash.limit).toHaveBeenCalledTimes(5);
  expect(logged).toHaveBeenCalled();
});
