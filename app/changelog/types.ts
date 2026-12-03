import * as z from "zod";
import { automaticEntrySchema, manualEntrySchema } from "../entries/types.ts";
import { recordChangeSchema } from "./record-change.ts";

export * from "./record-change.ts";

export const changelogSchema = recordChangeSchema.extend({
  factory_id: z.int32().positive(),
  center_id: z.int32().positive(),
  center_name: z.string().min(1),
  /** The entry's plate. Voids store no old or new plate, so the table shows this instead. */
  vehicle_number: z.string().min(1),
  /** The changed entry as its entries view returns it, with its current weighment embedded. */
  entry: z.union([automaticEntrySchema, manualEntrySchema]),
});

export type Changelog = z.infer<typeof changelogSchema>;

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
  vehicle_number,
  entry
` as const;
