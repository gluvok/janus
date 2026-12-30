export interface SlideResult {
  ok: boolean;
  /** Hit timestamps still inside the window, including this one when it was allowed. */
  hits: number[];
  /** Wait until the oldest hit ages out; 0 when allowed. */
  retryAfterMs: number;
}

/** Sliding log: allow the hit at `now` if fewer than `points` hits fall inside `windowMs`. */
export function slide(hits: number[], now: number, points: number, windowMs: number): SlideResult {
  const live = hits.filter((t) => t > now - windowMs);
  if (live.length < points) return { ok: true, hits: [...live, now], retryAfterMs: 0 };
  // The hit that must age out before one more fits; hits are stored oldest first.
  return { ok: false, hits: live, retryAfterMs: live[live.length - points] + windowMs - now };
}

/** Retry-After seconds for a wait in milliseconds; never below 1. */
export function retryAfterSeconds(ms: number): number {
  return Math.max(1, Math.ceil(ms / 1000));
}
