import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  CREATED_AT_FUTURE_MS,
  CREATED_AT_PAST_MS,
  createdAtFromUuidv7,
  idempotencyKeySchema,
  toWholeKg,
} from "@/device-ingest/input";

const KEY_ERROR = "Idempotency-Key header must be a UUIDv7.";
const NOW = Date.parse("2026-12-14T10:00:00.000Z");

/** UUIDv7 with the given epoch-ms prefix (48 bits) and fixed random parts. */
const uuidv7At = (ms: number) => {
  const hex = ms.toString(16).padStart(12, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8)}-7abc-8def-0123456789ab`;
};

describe("idempotencyKeySchema", () => {
  it("accepts a lowercase UUIDv7", () => {
    const key = uuidv7At(NOW);
    expect(idempotencyKeySchema.parse(key)).toBe(key);
  });

  it("accepts an uppercase UUIDv7", () => {
    expect(idempotencyKeySchema.safeParse(uuidv7At(NOW).toUpperCase()).success).toBe(true);
  });

  it("rejects a UUIDv4 with the exact text", () => {
    const result = idempotencyKeySchema.safeParse("550e8400-e29b-41d4-a716-446655440000");
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(KEY_ERROR);
  });

  it("rejects an empty key with the exact text", () => {
    const result = idempotencyKeySchema.safeParse("");
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(KEY_ERROR);
  });

  it("rejects a missing header (undefined) with the exact text", () => {
    const result = idempotencyKeySchema.safeParse(undefined);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(KEY_ERROR);
  });
});

describe("toWholeKg", () => {
  it("rounds half up", () => {
    expect(toWholeKg(1234.5)).toBe(1235);
  });

  it("rounds below half down to zero", () => {
    expect(toWholeKg(0.4)).toBe(0);
  });

  it("keeps whole numbers", () => {
    expect(toWholeKg(1000)).toBe(1000);
  });

  it("returns an integer within 0.5 of any finite weight in [0, 1e8]", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1e8, noNaN: true }), (x) => {
        const kg = toWholeKg(x);
        expect(Number.isInteger(kg)).toBe(true);
        expect(Math.abs(kg - x)).toBeLessThanOrEqual(0.5);
      }),
    );
  });
});

describe("created_at window constants", () => {
  it("are 30 days past and 5 minutes future", () => {
    expect(CREATED_AT_PAST_MS).toBe(30 * 86_400_000);
    expect(CREATED_AT_FUTURE_MS).toBe(5 * 60_000);
  });
});

describe("createdAtFromUuidv7", () => {
  it("returns the key's instant as ISO ms Z when inside the window", () => {
    const ms = NOW - 3_600_000;
    expect(createdAtFromUuidv7(uuidv7At(ms), NOW)).toBe(new Date(ms).toISOString());
    expect(createdAtFromUuidv7(uuidv7At(ms), NOW)).toMatch(/^\d{4}-\d\d-\d\dT[\d:]+\.\d{3}Z$/);
  });

  it("reads an uppercase key the same way", () => {
    const ms = NOW - 1000;
    expect(createdAtFromUuidv7(uuidv7At(ms).toUpperCase(), NOW)).toBe(new Date(ms).toISOString());
  });

  it("uses server time for epoch 0", () => {
    expect(createdAtFromUuidv7(uuidv7At(0), NOW)).toBe(new Date(NOW).toISOString());
  });

  it("uses server time for the year 10889 maximum", () => {
    const max = 2 ** 48 - 1;
    expect(createdAtFromUuidv7(uuidv7At(max), NOW)).toBe(new Date(NOW).toISOString());
  });

  it("accepts both window edges and rejects one ms outside", () => {
    const oldest = NOW - CREATED_AT_PAST_MS;
    const newest = NOW + CREATED_AT_FUTURE_MS;
    expect(createdAtFromUuidv7(uuidv7At(oldest), NOW)).toBe(new Date(oldest).toISOString());
    expect(createdAtFromUuidv7(uuidv7At(newest), NOW)).toBe(new Date(newest).toISOString());
    expect(createdAtFromUuidv7(uuidv7At(oldest - 1), NOW)).toBe(new Date(NOW).toISOString());
    expect(createdAtFromUuidv7(uuidv7At(newest + 1), NOW)).toBe(new Date(NOW).toISOString());
  });

  it("always parses and lies in [now - 30d, now + 5min] for any UUIDv7-shaped key", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 48 - 1 }), (ms) => {
        const parsed = Date.parse(createdAtFromUuidv7(uuidv7At(ms), NOW));
        expect(Number.isNaN(parsed)).toBe(false);
        expect(parsed).toBeGreaterThanOrEqual(NOW - CREATED_AT_PAST_MS);
        expect(parsed).toBeLessThanOrEqual(NOW + CREATED_AT_FUTURE_MS);
      }),
    );
  });
});
