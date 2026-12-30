import fc from "fast-check";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  assertNotBlocked,
  clearFailures,
  clientIp,
  enforceRateLimit,
  recordFailure,
} from "@/server/rate-limit/enforce";
import { LIMITERS, type LimiterName } from "@/server/rate-limit/limiters";

// In-memory stand-in for the Durable Object: one hit log per object name, built on `slide`.
const stub = vi.hoisted(() => ({
  logs: new Map<string, number[]>(),
  broken: false,
  error: undefined as unknown,
}));

vi.mock("../../durable-objects/rate-limit", async () => {
  const { slide } = await import("@/server/rate-limit/window");
  const check = () => {
    if (stub.broken) throw stub.error;
  };
  const spend = (name: string, points: number, windowMs: number) => {
    const res = slide(stub.logs.get(name) ?? [], Date.now(), points, windowMs);
    stub.logs.set(name, res.hits);
    return { ok: res.ok, retryAfterMs: res.retryAfterMs };
  };
  return {
    RateLimit: {
      get: (name: string) => ({
        hit: async (points: number, windowMs: number) => (check(), spend(name, points, windowMs)),
        peek: async (points: number, windowMs: number) => {
          check();
          const { ok, retryAfterMs } = slide(
            stub.logs.get(name) ?? [],
            Date.now(),
            points,
            windowMs,
          );
          return { ok, retryAfterMs };
        },
        fail: async (points: number, windowMs: number) => {
          check();
          spend(name, points, windowMs);
        },
        clear: async () => {
          check();
          stub.logs.delete(name);
        },
      }),
    },
  };
});

const FAIL_CLOSED: LimiterName[] = [
  "login_fail",
  "admin_password_fail",
  "account_password_fail",
  "device_key_fail",
  "factory_key_fail",
  "admin_panel",
];
const START = Date.UTC(2026, 11, 15);
const KEY = "alice|203.0.113.5";

let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: START });
  stub.logs.clear();
  stub.broken = false;
  stub.error = undefined;
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function breakLimiter(error: unknown) {
  stub.broken = true;
  stub.error = error;
}

it("refuses the 6th login_fail hit with a 429, and clearFailures resets the budget", async () => {
  for (let i = 0; i < 5; i++) expect(await enforceRateLimit("login_fail", KEY)).toBeNull();

  const res = await enforceRateLimit("login_fail", KEY);

  expect(res?.status).toBe(429);
  expect(res?.headers.get("Retry-After")).toBe("900");
  expect(await res?.json()).toEqual({ error: "Too many requests. Try again in 900 seconds." });
  // Another key has its own budget.
  expect(await enforceRateLimit("login_fail", "bob|203.0.113.5")).toBeNull();

  await clearFailures("login_fail", KEY);

  expect(await enforceRateLimit("login_fail", KEY)).toBeNull();
});

it("assertNotBlocked peeks without spending, and blocks once recordFailure fills the budget", async () => {
  for (let i = 0; i < 10; i++) expect(await assertNotBlocked("login_fail", KEY)).toBeNull();
  for (let i = 0; i < 4; i++) await recordFailure("login_fail", KEY);
  expect(await assertNotBlocked("login_fail", KEY)).toBeNull();

  await recordFailure("login_fail", KEY);
  // Past the limit, recording more failures is not an error.
  await expect(recordFailure("login_fail", KEY)).resolves.toBeUndefined();

  expect((await assertNotBlocked("login_fail", KEY))?.status).toBe(429);
});

it("rounds Retry-After up to whole seconds and never below 1", async () => {
  for (let i = 0; i < 5; i++) await recordFailure("login_fail", KEY);
  const windowMs = LIMITERS.login_fail.windowMs;

  vi.setSystemTime(START + windowMs - 1001);
  const twoSeconds = await assertNotBlocked("login_fail", KEY);
  vi.setSystemTime(START + windowMs - 1);
  const oneSecond = await assertNotBlocked("login_fail", KEY);
  vi.setSystemTime(START + windowMs);
  const free = await assertNotBlocked("login_fail", KEY);

  expect(twoSeconds?.headers.get("Retry-After")).toBe("2");
  expect(oneSecond?.headers.get("Retry-After")).toBe("1");
  expect(free).toBeNull();
});

it.each(FAIL_CLOSED)(
  "%s fails closed with Retry-After 60 when the limiter throws",
  async (name) => {
    breakLimiter(new Error("Durable Object overloaded"));

    const hit = await enforceRateLimit(name, KEY);
    const peek = await assertNotBlocked(name, KEY);

    for (const res of [hit, peek]) {
      expect(res?.status).toBe(429);
      expect(res?.headers.get("Retry-After")).toBe("60");
    }
    expect(logged).toHaveBeenCalledWith(`rate-limit: ${name} unavailable`, expect.any(Error));
  },
);

it("every other limiter fails open when the limiter throws, with the same log", async () => {
  breakLimiter(new Error("Durable Object overloaded"));
  const open = (Object.keys(LIMITERS) as LimiterName[]).filter((n) => !FAIL_CLOSED.includes(n));
  expect(open).toContain("void");

  for (const name of open) {
    expect(await enforceRateLimit(name, KEY)).toBeNull();
    expect(await assertNotBlocked(name, KEY)).toBeNull();
    expect(logged).toHaveBeenCalledWith(`rate-limit: ${name} unavailable`, expect.any(Error));
  }
});

it("recordFailure and clearFailures never throw when the limiter throws; they only log", async () => {
  breakLimiter(new Error("Durable Object overloaded"));

  await expect(recordFailure("login_fail", KEY)).resolves.toBeUndefined();
  await expect(clearFailures("device_key_fail", KEY)).resolves.toBeUndefined();

  expect(logged).toHaveBeenCalledWith("rate-limit: login_fail unavailable", expect.any(Error));
  expect(logged).toHaveBeenCalledWith("rate-limit: device_key_fail unavailable", expect.any(Error));
});

it("property: a fail-closed limiter never returns null for any thrown value", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.constantFrom(...FAIL_CLOSED),
      fc.anything(),
      fc.boolean(),
      async (name, error, peek) => {
        breakLimiter(error);
        const res = peek ? await assertNotBlocked(name, KEY) : await enforceRateLimit(name, KEY);
        expect(res?.status).toBe(429);
        expect(res?.headers.get("Retry-After")).toBe("60");
      },
    ),
  );
});

it("property: allowed hits in any window between clears never exceed the limiter's points", async () => {
  const { points, windowMs } = LIMITERS.admin_panel;
  const step = fc.record({
    op: fc.oneof(
      { arbitrary: fc.constant("hit"), weight: 8 },
      { arbitrary: fc.constant("fail"), weight: 2 },
      { arbitrary: fc.constant("clear"), weight: 1 },
    ),
    // Short waits, so sequences often push past the limit inside one window.
    waitMs: fc.integer({ min: 0, max: windowMs / 10 }),
  });

  await fc.assert(
    fc.asyncProperty(fc.array(step, { maxLength: 60 }), async (steps) => {
      stub.logs.clear();
      let now = START;
      let segment = 0;
      const allowed: { at: number; segment: number }[] = [];
      for (const { op, waitMs } of steps) {
        now += waitMs;
        vi.setSystemTime(now);
        if (op === "clear") {
          await clearFailures("admin_panel", KEY);
          segment += 1;
        } else if (op === "fail") {
          await recordFailure("admin_panel", KEY);
        } else if ((await enforceRateLimit("admin_panel", KEY)) === null) {
          allowed.push({ at: now, segment });
        }
      }
      for (const end of allowed) {
        const inWindow = allowed.filter(
          (h) => h.segment === end.segment && h.at > end.at - windowMs && h.at <= end.at,
        );
        expect(inWindow.length).toBeLessThanOrEqual(points);
      }
    }),
  );
});

it("clientIp reads only CF-Connecting-IP and ignores x-forwarded-for", () => {
  const forged = new Request("http://localhost/api", {
    headers: { "x-forwarded-for": "1.2.3.4" },
  });
  const real = new Request("http://localhost/api", {
    headers: { "CF-Connecting-IP": "198.51.100.7", "x-forwarded-for": "1.2.3.4" },
  });

  expect(clientIp(forged)).toBe("unknown");
  expect(clientIp(real)).toBe("198.51.100.7");
});
