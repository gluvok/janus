import * as z from "zod";
import { userRoleEnum } from "../users/types.ts";

// Kept apart from ./types.ts, whose changelog row embeds an entry: the entry and weighment
// schemas embed these changes, so they can't import that file back.

export const CHANGELOG_ACTIONS = ["void", "plate_correction"] as const;
export type ChangelogAction = (typeof CHANGELOG_ACTIONS)[number];
export const changelogActionSchema = z.enum(CHANGELOG_ACTIONS);

/** An entry's type before the change; a void entry can't be changed again. */
export const CHANGELOG_ENTRY_TYPES = ["in", "out"] as const;
export const changelogEntryTypeSchema = z.enum(CHANGELOG_ENTRY_TYPES);

/** One change as embedded in an entry or weighment row (its `changelogs` column). */
export const recordChangeSchema = z.strictObject({
  id: z.int32().positive(),
  entry_id: z.int32().positive(),
  weighment_id: z.int32().positive().nullable(),
  action: changelogActionSchema,
  entry_type: changelogEntryTypeSchema,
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
