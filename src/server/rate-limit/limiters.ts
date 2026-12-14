const MINUTE_MS = 60_000;

// Names, points and windows copied from the migration's lib/rate-limit/limiters.ts.
export const LIMITERS = {
  /** Signed-out requests from one address, so nobody can hammer the session lookup. */
  anonymous: { points: 30, windowMs: MINUTE_MS },
} as const;

export type LimiterName = keyof typeof LIMITERS;
