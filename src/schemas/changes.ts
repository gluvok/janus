// Change row schema, ported from the migration (lib/schemas/changes/*). The change record
// shared with entries and weighments lives in ./records.ts so the three files don't import each
// other in a cycle; it is re-exported here under the migration's names.
import * as z from "zod";

import { automaticEntrySchema, manualEntrySchema } from "./entries.ts";
import { recordChangeSchema, selectColumns } from "./records.ts";
import { automaticWeighmentSchema, manualWeighmentSchema } from "./weighments.ts";

export {
  CHANGE_ACTIONS,
  CHANGE_ENTRY_TYPES,
  changeActionSchema,
  changeEntryTypeSchema,
  recordChangeSchema,
  type ChangeAction,
  type RecordChange,
} from "./records.ts";

const weighment = z.union([automaticWeighmentSchema, manualWeighmentSchema]).nullable();

export const changeSchema = recordChangeSchema.extend({
  factory_id: z.int32().positive(),
  center_id: z.int32().positive(),
  center_name: z.string().min(1),
  /** The entry's plate. Voids and splits store no old or new plate, so the table shows this instead. */
  vehicle_number: z.string().min(1),
  /** The changed entry as its entries view returns it, with its current weighment embedded. */
  entry: z.union([automaticEntrySchema, manualEntrySchema]),
  /** Weighment the entry was in before the change, or null if unpaired. */
  weighment,
  /** Weighment the entry is in after the change, or null if unpaired. */
  new_weighment: weighment,
});

export type Changes = z.infer<typeof changeSchema>;

export const CHANGE_SELECT_PROJECTION = selectColumns(changeSchema);
