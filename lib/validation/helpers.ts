import * as z from "zod";

const STATE_CODES = [
  "AN",
  "AP",
  "AR",
  "AS",
  "BR",
  "CH",
  "CG",
  "DD",
  "DL",
  "DN",
  "GA",
  "GJ",
  "HR",
  "HP",
  "JK",
  "JH",
  "KA",
  "KL",
  "LA",
  "LD",
  "MP",
  "MH",
  "MN",
  "ML",
  "MZ",
  "NL",
  "OD",
  "OR",
  "PB",
  "PY",
  "RJ",
  "SK",
  "TN",
  "TG",
  "TS",
  "TR",
  "UP",
  "UA",
  "UK",
  "WB",
] as const;

export const apiKeySchema = z
  .string()
  .trim()
  .regex(/^[a-f0-9]{64}$/);

/** A device upload's Idempotency-Key header: a retried upload resends it and is recorded once. */
export const idempotencyKeySchema = z.uuidv7({ error: "Idempotency-Key header must be a UUIDv7." });

const INDIAN_PLATE_REGEX = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/i;

export function normalizeVehicleNumber(val: string): string {
  return val.replace(/[\s-]+/g, "").toUpperCase();
}

export function isValidIndianPlate(plate: string): boolean {
  const normalized = normalizeVehicleNumber(plate);
  const match = normalized.match(INDIAN_PLATE_REGEX);
  if (!match) return false;

  const state = match[1];
  return (STATE_CODES as readonly string[]).includes(state);
}

export const vehicleNumberSchema = z
  .string()
  .overwrite(normalizeVehicleNumber)
  .refine(isValidIndianPlate, {
    error: "Invalid Indian vehicle registration number format.",
  });

export const correctPlateSchema = vehicleNumberSchema.refine(
  (v) => v.length >= 8 && v.length <= 11,
  { error: "Vehicle number must be between 8 and 11 characters." },
);

export const CHANGE_REASON_MIN_LENGTH = 5;
export const CHANGE_REASON_MAX_LENGTH = 500;

/** Mandatory reason for voiding a record or correcting a plate; recorded in Changes. */
export const changeReasonSchema = z
  .string({ error: "Reason is required." })
  .trim()
  // Counts characters the way the database CHECK does, not UTF-16 units.
  .refine((reason) => Array.from(reason).length >= CHANGE_REASON_MIN_LENGTH, {
    error: `Reason must be at least ${CHANGE_REASON_MIN_LENGTH} characters.`,
  })
  .refine((reason) => Array.from(reason).length <= CHANGE_REASON_MAX_LENGTH, {
    error: `Reason must be at most ${CHANGE_REASON_MAX_LENGTH} characters.`,
  });

/** A plate correction as submitted by the dialog; the API adds the record id. */
export const plateCorrectionSchema = z.strictObject({
  vehicle_number: correctPlateSchema,
  reason: changeReasonSchema,
});

/** A trimmed display name of 3 to `max` characters, its errors naming the field as `label`. */
export const boundedNameSchema = (label: string, max = 50) =>
  z
    .string()
    .trim()
    .min(3, { error: `${label} must be at least 3 characters` })
    .max(max, { error: `${label} must not exceed ${max} characters` });
