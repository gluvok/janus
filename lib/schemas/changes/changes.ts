import * as z from "zod";
import { automaticEntrySchema, manualEntrySchema } from "../entries/schemas.ts";
import { automaticWeighmentSchema, manualWeighmentSchema } from "../weighments/schemas.ts";
import { recordChangeSchema } from "./record-change.ts";
import { selectColumns } from "../select-columns.ts";

export const changeSchema = recordChangeSchema.extend({
  factory_id: z.int32().positive(),
  center_id: z.int32().positive(),
  center_name: z.string().min(1),
  /** The entry's plate. Voids and splits store no old or new plate, so the table shows this instead. */
  vehicle_number: z.string().min(1),
  /** The changed entry as its entries view returns it, with its current weighment embedded. */
  entry: z.union([automaticEntrySchema, manualEntrySchema]),
  /** The weighment the entry was in before the change, as its weighments view returns it. */
  weighment: z.union([automaticWeighmentSchema, manualWeighmentSchema]).nullable(),
  /** The weighment the entry is in after the change, as its weighments view returns it. */
  new_weighment: z.union([automaticWeighmentSchema, manualWeighmentSchema]).nullable(),
});

export type Changes = z.infer<typeof changeSchema>;

export const CHANGE_SELECT_PROJECTION = selectColumns(changeSchema);
