import { RateLimit } from "../../../durable-objects/rate-limit";
import { LIMITERS, type LimiterName } from "./limiters";
import { retryAfterSeconds } from "./window";

/** The caller's address as Cloudflare saw it; never x-forwarded-for, which any client can send. */
export function clientIp(request: Request): string {
  return request.headers.get("CF-Connecting-IP") ?? "unknown";
}

/** 429 with the same `{ error }` body as other errors, plus Retry-After in seconds. */
export function rateLimitResponse(retryAfterMs: number): Response {
  const seconds = retryAfterSeconds(retryAfterMs);
  return Response.json(
    { error: `Too many requests. Try again in ${seconds} seconds.` },
    { status: 429, headers: { "Retry-After": String(seconds) } },
  );
}

// Brute-force limiters key on attacker-chosen values, so an outage must not switch them off.
const FAIL_CLOSED: ReadonlySet<LimiterName> = new Set([
  "login_fail",
  "admin_password_fail",
  "account_password_fail",
  "device_key_fail",
  "factory_key_fail",
  "admin_panel",
]);
// A fixed wait while the limiter is down, because how long the outage lasts is unknown.
const UNAVAILABLE_RETRY_MS = 60_000;

type Limiter = ReturnType<typeof RateLimit.get>;
type Verdict = { ok: boolean; retryAfterMs: number };

function logUnavailable(name: LimiterName, err: unknown): void {
  console.error(`rate-limit: ${name} unavailable`, err);
}

/** Runs one check; on an outage, brute-force limiters refuse and every other limiter allows. */
async function check(
  name: LimiterName,
  key: string,
  ask: (limiter: Limiter, points: number, windowMs: number) => Promise<Verdict>,
): Promise<Response | null> {
  const { points, windowMs } = LIMITERS[name];
  try {
    const res = await ask(RateLimit.get(`${name}:${key}`), points, windowMs);
    return res.ok ? null : rateLimitResponse(res.retryAfterMs);
  } catch (err: unknown) {
    logUnavailable(name, err);
    return FAIL_CLOSED.has(name) ? rateLimitResponse(UNAVAILABLE_RETRY_MS) : null;
  }
}

/** Spends one request for `key`; resolves to a 429 response once the limit is reached, else null. */
export function enforceRateLimit(name: LimiterName, key: string): Promise<Response | null> {
  return check(name, key, (limiter, points, windowMs) => limiter.hit(points, windowMs));
}

/** Resolves to a 429 response if `key` has used up its budget, without spending any of it. */
export function assertNotBlocked(name: LimiterName, key: string): Promise<Response | null> {
  return check(name, key, (limiter, points, windowMs) => limiter.peek(points, windowMs));
}

/** Records one failure for `key`. Never throws: an outage is only logged. */
export async function recordFailure(name: LimiterName, key: string): Promise<void> {
  const { points, windowMs } = LIMITERS[name];
  try {
    await RateLimit.get(`${name}:${key}`).fail(points, windowMs);
  } catch (err: unknown) {
    logUnavailable(name, err);
  }
}

/** Forgets the failures recorded for `key`, once it gets the password or key right. Never throws. */
export async function clearFailures(name: LimiterName, key: string): Promise<void> {
  try {
    await RateLimit.get(`${name}:${key}`).clear();
  } catch (err: unknown) {
    logUnavailable(name, err);
  }
}
