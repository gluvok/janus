// Weighment row schemas, manual create schema and SELECT projections, ported from the migration
// (lib/schemas/weighments/*). Differences: weights are whole kg (integer columns), user ids are
// text, `images` are R2 keys, and automatic rows carry `plate_edited` instead of the entry
// created_at/updated_at columns the old UI compared.
import * as z from "zod";

import { imageFilesSchema } from "../device-ingest/images.ts";
import { correctPlateSchema } from "../device-ingest/plate.ts";
import { recordChangeSchema, recordRoleSchema, selectColumns } from "./records.ts";

/** Largest weight in whole kg; the migration allowed 99,999,999.99 kg with two decimals. */
export const MAX_WEIGHT_KG = 99_999_999;

/** A weight typed into a manual form; `requiredError` is shown when the field is left empty. */
export function manualWeightSchema(requiredError: string) {
  // The database columns are integers, so a fraction would be rounded after these checks ran.
  return z
    .number({ error: requiredError })
    .int({ error: "Weight must be a whole number of kilograms." })
    .positive({ error: "Weight must be greater than 0." })
    .max(MAX_WEIGHT_KG, { error: "Weight must not exceed 99,999,999 kg." });
}

export const WEIGHMENT_TYPES = ["inbound", "outbound", "void", "split"] as const;
export type WeighmentType = (typeof WEIGHMENT_TYPES)[number];
export const weighmentTypeSchema = z.enum(WEIGHMENT_TYPES);

export const MANUAL_WEIGHMENT_TYPES = ["inbound", "outbound", "void"] as const;
export type ManualWeighmentType = (typeof MANUAL_WEIGHMENT_TYPES)[number];

/** Void entries and void/split weighments are kept only as history: no slip download or edits. */
export function isRetiredRecordType(type: string): boolean {
  return type === "void" || type === "split";
}

const kg = z.int().positive().max(MAX_WEIGHT_KG);
const r2Keys = z.array(z.string().min(1));

const baseWeighmentFields = {
  id: z.int32().positive(),
  factory_id: z.int32().positive(),
  in_entry_id: z.int32().positive(),
  out_entry_id: z.int32().positive(),
  vehicle_number: z.string().min(1),
  gross: kg,
  tare: kg,
  /** gross - tare, so never negative. */
  net: z.int().nonnegative().max(MAX_WEIGHT_KG),
  /** Each entry's own reading; gross and tare alone don't say which came first once void. */
  in_weight: kg,
  out_weight: kg,
  type: weighmentTypeSchema,
  in_time: z.string(),
  out_time: z.string(),
  in_center_id: z.int32().positive(),
  in_center_name: z.string().min(1),
  out_center_id: z.int32().positive(),
  out_center_name: z.string().min(1),
  in_images: r2Keys,
  out_images: r2Keys,
  images: r2Keys,
  changes: z.array(recordChangeSchema),
  created_at: z.string(),
  updated_at: z.string(),
};

export const automaticWeighmentSchema = z.strictObject({
  ...baseWeighmentFields,
  /** A plate_correction change exists for either entry (amendment F6). */
  plate_edited: z.boolean(),
});

export type AutomaticWeighment = z.infer<typeof automaticWeighmentSchema>;

export const manualWeighmentSchema = z.strictObject({
  ...baseWeighmentFields,
  in_creator_id: z.string().min(1),
  in_creator_name: z.string().min(1),
  in_creator_username: z.string().min(1),
  in_creator_role: recordRoleSchema,
  out_creator_id: z.string().min(1),
  out_creator_name: z.string().min(1),
  out_creator_username: z.string().min(1),
  out_creator_role: recordRoleSchema,
});

export type ManualWeighment = z.infer<typeof manualWeighmentSchema>;

export type Weighment = AutomaticWeighment | ManualWeighment;

export function isManualWeighment(weighment: Weighment): weighment is ManualWeighment {
  return "in_creator_id" in weighment;
}

export const AUTOMATIC_WEIGHMENT_SELECT_PROJECTION = selectColumns(automaticWeighmentSchema);
export const MANUAL_WEIGHMENT_SELECT_PROJECTION = selectColumns(manualWeighmentSchema);

export const createManualWeighmentSchema = z
  .strictObject({
    vehicle_number: correctPlateSchema,
    in_center_id: z.int32().positive({ error: "Select the in center." }),
    out_center_id: z.int32().positive({ error: "Select the out center." }),
    in_weight: manualWeightSchema("Enter the in weight."),
    out_weight: manualWeightSchema("Enter the out weight."),
    in_images: imageFilesSchema,
    out_images: imageFilesSchema,
  })
  .refine((v) => v.in_weight !== v.out_weight, {
    error: "In and out weights must differ.",
    path: ["out_weight"],
  });

export type CreateManualWeighmentInput = z.infer<typeof createManualWeighmentSchema>;
