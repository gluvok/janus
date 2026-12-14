import { expect, it } from "vitest";

import { LIMITERS } from "@/server/rate-limit/limiters";
import { retryAfterSeconds, slide } from "@/server/rate-limit/window";

const { points, windowMs } = LIMITERS.anonymous;

function spend(count: number, start: number): number[] {
  let hits: number[] = [];
  for (let i = 0; i < count; i++) {
    const res = slide(hits, start + i, points, windowMs);
    expect(res.ok).toBe(true);
    hits = res.hits;
  }
  return hits;
}

it("refuses the hit past the limit inside the window, with Retry-After of at least 1", () => {
  const hits = spend(points, 0);

  const res = slide(hits, windowMs - 1, points, windowMs);

  expect(res.ok).toBe(false);
  expect(res.hits).toEqual(hits);
  expect(res.retryAfterMs).toBeGreaterThan(0);
  expect(retryAfterSeconds(res.retryAfterMs)).toBeGreaterThanOrEqual(1);
});

it("allows a hit once the oldest hit ages out of the window", () => {
  const hits = spend(points, 0);

  const res = slide(hits, windowMs, points, windowMs);

  expect(res.ok).toBe(true);
  expect(res.hits).toHaveLength(points);
  expect(res.retryAfterMs).toBe(0);
});
