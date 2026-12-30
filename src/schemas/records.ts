// Record actions (void, plate correction) and the change record they leave behind, ported from
// the migration (lib/validation/void.ts, lib/api/plate-correction.ts, lib/validation/helpers.ts,
// lib/schemas/changes/record-change.ts). This file is the leaf the entry, weighment and
// changes schemas build on, so they can embed a change without importing each other in a cycle.
// It imports nothing server-only: the UI shares these schemas.
import * as z from "zod";

import { correctPlateSchema } from "../device-ingest/plate.ts";
import { USER_ROLES, type UserRole, userRoleEnum } from "./users.ts";

/** The SELECT list for a row schema, so the query and the parser can't drift apart. */
export function selectColumns(schema: z.ZodObject): string {
  return Object.keys(schema.shape).join(", ");
}

/** The user roles (src/schemas/users.ts); entries and change records embed the acting user's role. */
export const RECORD_ROLES = USER_ROLES;
export type RecordRole = UserRole;
export const recordRoleSchema = userRoleEnum;

export const CHANGE_REASON_MIN_LENGTH = 5;
export const CHANGE_REASON_MAX_LENGTH = 500;

/** Mandatory reason for voiding a record or correcting a plate; stored in the changes table. */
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

export const voidRecordSchema = z.strictObject({
  id: z.int32().positive({ error: "Record ID must be a positive integer" }),
  reason: changeReasonSchema,
});

export type VoidRecordInput = z.infer<typeof voidRecordSchema>;

/** A plate correction as submitted by the dialog; the API adds the record id. */
export const plateCorrectionSchema = z.strictObject({
  vehicle_number: correctPlateSchema,
  reason: changeReasonSchema,
});

export const correctPlateBodySchema = plateCorrectionSchema.extend({
  id: z.int32().positive({ error: "Record ID must be a positive 32-bit integer." }),
});

export type CorrectPlateBody = z.infer<typeof correctPlateBodySchema>;

export const CHANGE_ACTIONS = ["void", "plate_correction", "split"] as const;
export type ChangeAction = (typeof CHANGE_ACTIONS)[number];
export const changeActionSchema = z.enum(CHANGE_ACTIONS);

/** An entry's type before the change; a void entry can't be changed again. */
export const CHANGE_ENTRY_TYPES = ["in", "out"] as const;
export const changeEntryTypeSchema = z.enum(CHANGE_ENTRY_TYPES);

/** One change as embedded in an entry or weighment row (its `changes` column). */
export const recordChangeSchema = z.strictObject({
  id: z.int32().positive(),
  entry_id: z.int32().positive(),
  weighment_id: z.int32().positive().nullable(),
  new_weighment_id: z.int32().positive().nullable(),
  action: changeActionSchema,
  entry_type: changeEntryTypeSchema,
  old_vehicle_number: z.string().nullable(),
  new_vehicle_number: z.string().nullable(),
  reason: z.string().min(1),
  /** Text id of the acting user (Better Auth `user.id`). */
  actor_id: z.string().min(1),
  actor_name: z.string().min(1),
  actor_username: z.string().min(1),
  actor_role: recordRoleSchema,
  created_at: z.string(),
});

export type RecordChange = z.infer<typeof recordChangeSchema>;
