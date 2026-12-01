import { z } from "zod";
import { userRoleEnum } from "../users/types.ts";

export const CHANGELOG_ACTIONS = ["void", "plate_correction"] as const;
export type ChangelogAction = (typeof CHANGELOG_ACTIONS)[number];
export const changelogActionSchema = z.enum(CHANGELOG_ACTIONS);

/** An entry's type before the change; a void entry can't be changed again. */
export const CHANGELOG_ENTRY_TYPES = ["in", "out"] as const;
export const changelogEntryTypeSchema = z.enum(CHANGELOG_ENTRY_TYPES);

export const changelogSchema = z
  .object({
    id: z.int32().positive(),
    factory_id: z.int32().positive(),
    entry_id: z.int32().positive(),
    weighment_id: z.int32().positive().nullable(),
    action: changelogActionSchema,
    entry_type: changelogEntryTypeSchema,
    vehicle_number: z.string().min(1),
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
  })
  .strict();

export type Changelog = z.infer<typeof changelogSchema>;

export const CHANGELOG_SELECT_PROJECTION = `
  id,
  factory_id,
  entry_id,
  weighment_id,
  action,
  entry_type,
  vehicle_number,
  old_vehicle_number,
  new_vehicle_number,
  reason,
  center_id,
  center_name,
  actor_id,
  actor_name,
  actor_username,
  actor_role,
  created_at
` as const;
