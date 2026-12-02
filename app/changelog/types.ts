import { z } from "zod";
import { userRoleEnum } from "../users/types.ts";

export const CHANGELOG_ACTIONS = ["void", "plate_correction"] as const;
export type ChangelogAction = (typeof CHANGELOG_ACTIONS)[number];
export const changelogActionSchema = z.enum(CHANGELOG_ACTIONS);

/** An entry's type before the change; a void entry can't be changed again. */
export const CHANGELOG_ENTRY_TYPES = ["in", "out"] as const;
export const changelogEntryTypeSchema = z.enum(CHANGELOG_ENTRY_TYPES);

export const changelogSchema = z.strictObject({
  id: z.int32().positive(),
  factory_id: z.int32().positive(),
  entry_id: z.int32().positive(),
  weighment_id: z.int32().positive().nullable(),
  action: changelogActionSchema,
  entry_type: changelogEntryTypeSchema,
  old_vehicle_number: z.string().nullable(),
  new_vehicle_number: z.string().nullable(),
  reason: z.string().min(1),
  center_id: z.int32().positive(),
  center_name: z.string().min(1),
  actor_id: z.int32().positive(),
  actor_name: z.string().min(1),
  actor_username: z.string().min(1),
  actor_role: userRoleEnum,
  created_at: z.string(),
  /** The entry's plate. Voids store no old or new plate, so the table shows this instead. */
  vehicle_number: z.string().min(1),
});

export type Changelog = z.infer<typeof changelogSchema>;

/** One change as embedded in an entry or weighment row (its `changelogs` column). */
export const recordChangeSchema = changelogSchema.pick({
  id: true,
  entry_id: true,
  weighment_id: true,
  action: true,
  entry_type: true,
  old_vehicle_number: true,
  new_vehicle_number: true,
  reason: true,
  actor_id: true,
  actor_name: true,
  actor_username: true,
  actor_role: true,
  created_at: true,
});

export type RecordChange = z.infer<typeof recordChangeSchema>;

export const CHANGELOG_SELECT_PROJECTION = `
  id,
  factory_id,
  entry_id,
  weighment_id,
  action,
  entry_type,
  old_vehicle_number,
  new_vehicle_number,
  reason,
  center_id,
  center_name,
  actor_id,
  actor_name,
  actor_username,
  actor_role,
  created_at,
  vehicle_number
` as const;
