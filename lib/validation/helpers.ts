import * as z from "zod";

const STATE_CODES = new Set([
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
]);

export const apiKeySchema = z
  .string()
  .trim()
  .regex(/^[a-f0-9]{64}$/, { error: "API key must be 64 lowercase hexadecimal characters." });

export const emailSchema = (max = 254) =>
  z
    .string()
    .trim()
    .toLowerCase()
    .pipe(
      z
        .email({ error: "Enter a valid email address." })
        .max(max, { error: `Shorten the email address to ${max} characters or fewer.` }),
    );

/** A device upload's Idempotency-Key header: a retried upload resends it and is recorded once. */
export const idempotencyKeySchema = z.uuidv7({ error: "Idempotency-Key header must be a UUIDv7." });

/** The `idempotency_key` field of a manual form: sent again, the form is recorded once. */
export const formIdempotencyKeySchema = z
  .uuid({ error: "idempotency_key must be a UUID." })
  .nullable();

const INDIAN_PLATE_REGEX = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/;

export function normalizeVehicleNumber(val: string): string {
  return val.replace(/[\s-]+/g, "").toUpperCase();
}

export function isValidIndianPlate(plate: string): boolean {
  const normalized = normalizeVehicleNumber(plate);
  const match = normalized.match(INDIAN_PLATE_REGEX);
  if (!match) return false;

  const state = match[1];
  return STATE_CODES.has(state);
}

export const vehicleNumberSchema = z
  .string()
  .overwrite(normalizeVehicleNumber)
  .refine(isValidIndianPlate, {
    error: "Enter a valid Indian plate number (for example, OD02AB1234).",
  });

export const correctPlateSchema = vehicleNumberSchema.refine(
  (v) => v.length >= 8 && v.length <= 11,
  { error: "Vehicle number must be between 8 and 11 characters (for example, OD02AB1234)." },
);

export const CHANGE_REASON_MIN_LENGTH = 5;
export const CHANGE_REASON_MAX_LENGTH = 500;

/** Mandatory reason for voiding a record or correcting a plate; recorded in Changes. */
export const changeReasonSchema = z
  .string({ error: "Reason is required." })
  .trim()
  // Counts characters the way the database CHECK does, not UTF-16 units.
  .superRefine((reason, ctx) => {
    const length = Array.from(reason).length;
    if (length < CHANGE_REASON_MIN_LENGTH) {
      ctx.addIssue({
        code: "custom",
        message: `Reason must be at least ${CHANGE_REASON_MIN_LENGTH} characters.`,
      });
    } else if (length > CHANGE_REASON_MAX_LENGTH) {
      ctx.addIssue({
        code: "custom",
        message: `Reason must be at most ${CHANGE_REASON_MAX_LENGTH} characters.`,
      });
    }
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
    .min(3, { error: `${label} must be at least 3 characters.` })
    .max(max, { error: `${label} must not exceed ${max} characters.` });
