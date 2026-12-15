import * as z from "zod";
import { userRoleEnum } from "../users.ts";

// Kept apart from ./changes.ts, whose change row embeds an entry: the entry and weighment
// schemas embed these changes, so they can't import that file back.

/**
 * split: the entry's partner had its plate corrected, so the weighment they formed was marked
 * split. Split rows carry no plates, only the weighment that was split.
 */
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
  /** The weighment the entry was in before the change (null when it was unpaired). */
  weighment_id: z.int32().positive().nullable(),
  /** The weighment the entry is in after the change (null when it is unpaired). */
  new_weighment_id: z.int32().positive().nullable(),
  action: changeActionSchema,
  entry_type: changeEntryTypeSchema,
  old_vehicle_number: z.string().nullable(),
  new_vehicle_number: z.string().nullable(),
  reason: z.string().min(1),
  actor_id: z.int32().positive(),
  actor_name: z.string().min(1),
  actor_username: z.string().min(1),
  actor_role: userRoleEnum,
  created_at: z.string(),
});

export type RecordChange = z.infer<typeof recordChangeSchema>;
