import { RateLimiterMemory, RateLimiterRes, type RateLimiterAbstract } from "rate-limiter-flexible";
import { StatusCodes } from "http-status-codes";

/**
 * Request limits, counted in this server process's memory. Counters reset when the server
 * restarts, and each instance counts on its own if the app runs on several.
 */

const FIFTEEN_MINUTES = 15 * 60;

/** Wrong usernames or passwords for one username from one address. */
export const LOGIN_FAILURES_ALLOWED = 5;
export const loginFailureLimiter = new RateLimiterMemory({
  keyPrefix: "login_fail",
  points: LOGIN_FAILURES_ALLOWED,
  duration: FIFTEEN_MINUTES,
  blockDuration: FIFTEEN_MINUTES,
});

/** Every login attempt from one address, right or wrong. */
export const loginAttemptLimiter = new RateLimiterMemory({
  keyPrefix: "login_ip",
  points: 30,
  duration: FIFTEEN_MINUTES,
});

function limiter(keyPrefix: string, points: number, duration: number, blockDuration = 0) {
  return new RateLimiterMemory({ keyPrefix, points, duration, blockDuration });
}

const MINUTE = 60;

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

/** Spends one request for `key`; throws RateLimitError once the limit is reached. */
export async function enforceRateLimit(
  limiter: RateLimiterAbstract,
  key: string | number,
): Promise<void> {
  try {
    await limiter.consume(String(key));
  } catch (err: unknown) {
    if (err instanceof RateLimiterRes) {
      throw new RateLimitError(toRetryAfterSeconds(err.msBeforeNext));
    }
    throw err;
  }
}

/** Throws RateLimitError if `key` has already used up `points` without spending another. */
export async function assertNotBlocked(
  limiter: RateLimiterAbstract,
  key: string,
  points: number,
): Promise<void> {
  const res = await limiter.get(key);
  if (res && res.consumedPoints >= points) {
    throw new RateLimitError(toRetryAfterSeconds(res.msBeforeNext));
  }
}

/** Records one failure for `key`. Going past the limit only extends the block. */
export async function recordFailure(limiter: RateLimiterAbstract, key: string): Promise<void> {
  await limiter.consume(key).catch((err: unknown) => {
    if (!(err instanceof RateLimiterRes)) throw err;
  });
}

/** The caller's address as the proxy in front of the app reports it. */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}
