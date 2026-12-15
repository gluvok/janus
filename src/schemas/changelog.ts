// Changelog row schema, ported from the migration (lib/schemas/changelog/*). The change record
// shared with entries and weighments lives in ./records.ts so the three files don't import each
// other in a cycle; it is re-exported here under the migration's names.
import * as z from "zod";

import { automaticEntrySchema, manualEntrySchema } from "./entries.ts";
import { recordChangeSchema, selectColumns } from "./records.ts";

export {
  CHANGELOG_ACTIONS,
  CHANGELOG_ENTRY_TYPES,
  changelogActionSchema,
  changelogEntryTypeSchema,
  recordChangeSchema,
  type ChangelogAction,
  type RecordChange,
} from "./records.ts";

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

export const CHANGELOG_SELECT_PROJECTION = selectColumns(changelogSchema);
