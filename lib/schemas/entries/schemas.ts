import * as z from "zod";
import { userReference, userRoleEnum, type UserReference } from "../users.ts";
import {
  automaticWeighmentSchema,
  manualWeighmentSchema,
  weighmentTypeSchema,
} from "../weighments/schemas.ts";
import { recordChangeSchema } from "../changes/record-change.ts";
import { MAX_WEIGHT } from "../../validation/weights.ts";

export const NO_PLATE_DETECTED = "NO_PLATE_DETECTED" as const;

export const ENTRY_TYPES = ["in", "out", "void"] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];
export const entryTypeSchema = z.enum(ENTRY_TYPES);

const baseEntryFields = {
  id: z.int32().positive(),
  factory_id: z.int32().positive(),
  center_id: z.int32().positive(),
  center_name: z.string().min(1),
  vehicle_number: z.string().min(1),
  weight: z.number().positive().max(MAX_WEIGHT),
  type: entryTypeSchema,
  weighment_id: z.int32().positive().nullable(),
  weighment_type: weighmentTypeSchema.nullable(),
  linked_entry_id: z.int32().positive().nullable(),
  weighment_created_at: z.string().nullable(),
  weighment_updated_at: z.string().nullable(),
  linked_entry_created_at: z.string().nullable(),
  linked_entry_updated_at: z.string().nullable(),
  linked_entry_vehicle_number: z.string().nullable(),
  linked_entry_weight: z.number().max(MAX_WEIGHT).nullable(),
  linked_entry_center_id: z.int32().positive().nullable(),
  linked_entry_center_name: z.string().nullable(),
  images: z.array(z.string()),
  changes: z.array(recordChangeSchema),
  created_at: z.string(),
  updated_at: z.string(),
};

export const automaticEntrySchema = z.strictObject({
  ...baseEntryFields,
  weighment: automaticWeighmentSchema.nullable(),
});

export type AutomaticEntry = z.infer<typeof automaticEntrySchema>;

export const manualEntrySchema = z.strictObject({
  ...baseEntryFields,
  creator_id: z.int32().positive(),
  creator_name: z.string().min(1),
  creator_username: z.string().min(1),
  creator_role: userRoleEnum,
  weighment: manualWeighmentSchema.nullable(),
});

export type ManualEntry = z.infer<typeof manualEntrySchema>;

export type Entry = AutomaticEntry | ManualEntry;

export function isManualEntry(entry: Entry): entry is ManualEntry {
  return "creator_id" in entry;
}

/** Who typed a manual entry in; null for an automatic one. */
export function entryCreator(entry: Entry): UserReference | null {
  return isManualEntry(entry) ? userReference(entry, "creator") : null;
}
