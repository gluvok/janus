import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { RateLimiterMemory, RateLimiterRes } from "rate-limiter-flexible";
import { StatusCodes } from "http-status-codes";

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
function limiter(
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

const MINUTE = 60;
const FIFTEEN_MINUTES = 15 * MINUTE;

/** Wrong usernames or passwords for one username from one address. */
export const LOGIN_FAILURES_ALLOWED = 5;
export const loginFailureLimiter = limiter(
  "login_fail",
  LOGIN_FAILURES_ALLOWED,
  FIFTEEN_MINUTES,
  FIFTEEN_MINUTES,
);

/** Every login attempt from one address, right or wrong. */
export const loginAttemptLimiter = limiter("login_ip", 30, FIFTEEN_MINUTES);
// Its own budget, so signing out never uses up the attempts left for signing in.
export const logoutLimiter = limiter("logout_ip", 30, FIFTEEN_MINUTES);

// Every limiter below is keyed per user (or per center for the device route), so one
// person's use never eats into another's.

/** Readings posted by one center's weighbridge. About 5 an hour, bursts of 2 a minute, and
 * offline catch-up posts one after another; the device waits and retries on a 429. */
export const deviceLimiter = limiter("device", 20, MINUTE);

/** Wrong x-api-key values from one address, before any center is known. */
export const DEVICE_KEY_FAILURES_ALLOWED = 10;
export const deviceKeyFailureLimiter = limiter(
  "device_key_fail",
  DEVICE_KEY_FAILURES_ALLOWED,
  FIFTEEN_MINUTES,
  FIFTEEN_MINUTES,
);

/** Every request to the onboarding panel's API from one address, right password or wrong. */
export const adminPanelLimiter = limiter("admin_panel", 5, MINUTE);

/** Wrong passwords for the onboarding panel from one address. */
export const ADMIN_PASSWORD_FAILURES_ALLOWED = 5;
export const adminPasswordFailureLimiter = limiter(
  "admin_password_fail",
  ADMIN_PASSWORD_FAILURES_ALLOWED,
  FIFTEEN_MINUTES,
  FIFTEEN_MINUTES,
);

/** Typed in by staff, with photos. */
export const manualEntryCreateLimiter = limiter("manual_entry_create", 5, MINUTE);
export const manualWeighmentCreateLimiter = limiter("manual_weighment_create", 5, MINUTE);

/** Voids across entries and weighments, both modes. */
export const voidLimiter = limiter("void", 5, MINUTE);

/** Plate corrections on automatic entries and weighments. */
export const plateCorrectionLimiter = limiter("plate_correction", 5, MINUTE);

export const centerUpdateLimiter = limiter("center_update", 5, MINUTE);
export const factoryUpdateLimiter = limiter("factory_update", 5, 10 * MINUTE);

/** Adding, editing and removing users. */
export const userWriteLimiter = limiter("user_write", 10, MINUTE);

/** The account dialog's save. */
export const accountUpdateLimiter = limiter("account_update", 5, FIFTEEN_MINUTES);

/** Wrong current passwords in the account dialog. */
export const ACCOUNT_PASSWORD_FAILURES_ALLOWED = 5;
export const accountPasswordFailureLimiter = limiter(
  "account_password_fail",
  ACCOUNT_PASSWORD_FAILURES_ALLOWED,
  FIFTEEN_MINUTES,
  FIFTEEN_MINUTES,
);

/** Support messages. */
export const supportLimiter = limiter("support", 5, 60 * MINUTE);

/** Table reads: search, filters, paging and refresh. Each table counts on its own. */
const tableRead = (name: string) => limiter(`read_${name}`, 30, MINUTE);
export const tableReadLimiters = {
  entriesAutomatic: tableRead("entries_automatic"),
  entriesManual: tableRead("entries_manual"),
  weighmentsAutomatic: tableRead("weighments_automatic"),
  weighmentsManual: tableRead("weighments_manual"),
  changelogsAutomatic: tableRead("changelogs_automatic"),
  changelogsManual: tableRead("changelogs_manual"),
  centers: tableRead("centers"),
  users: tableRead("users"),
};

/** The homepage activity summary: a load or date change every 6 seconds. */
export const dashboardReadLimiter = limiter("read_dashboard", 10, MINUTE);

/** The signed-in user's own record and factory settings. */
export const accountReadLimiter = limiter("read_account", 10, MINUTE);
export const factoryReadLimiter = limiter("read_factory", 10, MINUTE);

/** Health checks, per address: the keep-warm cron sends one every 30 minutes. */
export const healthCheckLimiter = limiter("health", 6, MINUTE);

/** Requests with no valid session, per address. */
export const anonymousLimiter = limiter("anonymous", 30, MINUTE);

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

/** Throws RateLimitError if `key` has already used up `points` without spending another. */
export async function assertNotBlocked(
  limiter: RateLimiter,
  key: string,
  points: number,
): Promise<void> {
  const { used, msBeforeNext } = await getUsage(limiter, key);
  if (used >= points) throw new RateLimitError(toRetryAfterSeconds(msBeforeNext));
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

/** The caller's address as the proxy in front of the app reports it. */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}
