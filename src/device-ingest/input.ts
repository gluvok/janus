import * as z from "zod";

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

/** created_at may be at most 30 days behind server time. */
export const CREATED_AT_PAST_MS = 30 * DAY_MS;
/** created_at may be at most 5 minutes ahead of server time (device clock skew). */
export const CREATED_AT_FUTURE_MS = 5 * MINUTE_MS;

/** Same text as the migration (janus-migration app/api/entries/automatic/route.ts:19). */
export const idempotencyKeySchema = z.uuidv7({ error: "Idempotency-Key header must be a UUIDv7." });

/** Whole kilograms (the column is an integer); half rounds up. Callers reject results below 1. */
export const toWholeKg = (weight: number): number => Math.round(weight);

/**
 * created_at from the UUIDv7's first 48 bits (epoch ms), as ISO with ms and Z.
 *
 * Differs from the migration: it used server now(). The key's clock is device-controlled, so a
 * value outside [now - 30 d, now + 5 min] (epoch 0, year 10889 whose ISO form breaks text
 * sorting) falls back to server time `nowMs`. Pairing orders by id, so it is unaffected.
 */
export const createdAtFromUuidv7 = (key: string, nowMs: number): string => {
  const keyMs = parseInt(key.replace(/-/g, "").slice(0, 12), 16);
  const inWindow = keyMs >= nowMs - CREATED_AT_PAST_MS && keyMs <= nowMs + CREATED_AT_FUTURE_MS;
  return new Date(inWindow ? keyMs : nowMs).toISOString();
};
