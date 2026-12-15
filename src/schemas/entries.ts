// Entry row schemas, manual create schema and SELECT projections, ported from the migration
// (lib/schemas/entries/*). Differences: weights are whole kg (integer columns), user ids are
// text, `images` are R2 keys, and rows carry `is_linked` and (automatic) `plate_edited` instead
// of the created_at/updated_at columns the old UI compared. The device POST schema stays in
// src/device-ingest/form.ts, which owns the multipart contract.
import * as z from "zod";

import { imageFilesSchema } from "../device-ingest/images.ts";
import { correctPlateSchema } from "../device-ingest/plate.ts";
import { recordChangeSchema, recordRoleSchema, selectColumns } from "./records.ts";
import {
  automaticWeighmentSchema,
  manualWeighmentSchema,
  manualWeightSchema,
  MAX_WEIGHT_KG,
  weighmentTypeSchema,
} from "./weighments.ts";

/** Same literal as NO_PLATE in db/schema/columns.ts, which is server-only. */
export const NO_PLATE_DETECTED = "NO_PLATE_DETECTED" as const;

export const ENTRY_TYPES = ["in", "out", "void"] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];
export const entryTypeSchema = z.enum(ENTRY_TYPES);

const kg = z.int().positive().max(MAX_WEIGHT_KG);

const baseEntryFields = {
  id: z.int32().positive(),
  factory_id: z.int32().positive(),
  center_id: z.int32().positive(),
  center_name: z.string().min(1),
  vehicle_number: z.string().min(1),
  weight: kg,
  type: entryTypeSchema,
  weighment_id: z.int32().positive().nullable(),
  weighment_type: weighmentTypeSchema.nullable(),
  linked_entry_id: z.int32().positive().nullable(),
  linked_entry_vehicle_number: z.string().nullable(),
  linked_entry_weight: kg.nullable(),
  linked_entry_center_id: z.int32().positive().nullable(),
  linked_entry_center_name: z.string().nullable(),
  /** The entry is paired into a weighment (weighment_id is set). */
  is_linked: z.boolean(),
  images: z.array(z.string().min(1)),
  changelogs: z.array(recordChangeSchema),
  created_at: z.string(),
  updated_at: z.string(),
};

export const automaticEntrySchema = z.strictObject({
  ...baseEntryFields,
  /** A plate_correction changelog exists for this entry or its current weighment (amendment F6). */
  plate_edited: z.boolean(),
  weighment: automaticWeighmentSchema.nullable(),
});

export type AutomaticEntry = z.infer<typeof automaticEntrySchema>;

export const manualEntrySchema = z.strictObject({
  ...baseEntryFields,
  creator_id: z.string().min(1),
  creator_name: z.string().min(1),
  creator_username: z.string().min(1),
  creator_role: recordRoleSchema,
  weighment: manualWeighmentSchema.nullable(),
});

export type ManualEntry = z.infer<typeof manualEntrySchema>;

export type Entry = AutomaticEntry | ManualEntry;

export function isManualEntry(entry: Entry): entry is ManualEntry {
  return "creator_id" in entry;
}

export const AUTOMATIC_ENTRY_SELECT_PROJECTION = selectColumns(automaticEntrySchema);
export const MANUAL_ENTRY_SELECT_PROJECTION = selectColumns(manualEntrySchema);

export const createManualEntrySchema = z.strictObject({
  vehicle_number: correctPlateSchema,
  center_id: z.int32().positive({ error: "Select a center." }),
  weight: manualWeightSchema("Enter the weight."),
  images: imageFilesSchema,
});

export type CreateManualEntryInput = z.infer<typeof createManualEntrySchema>;
