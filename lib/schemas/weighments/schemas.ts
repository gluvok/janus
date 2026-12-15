import * as z from "zod";
import { userRoleEnum } from "../users.ts";
import { recordChangeSchema } from "../changes/record-change.ts";
import { MAX_WEIGHT } from "../../validation/weights.ts";

/** A split weighment was broken up by a plate correction on one of its entries; it is kept, not deleted. */
export const WEIGHMENT_TYPES = ["inbound", "outbound", "void", "split"] as const;
export type WeighmentType = (typeof WEIGHMENT_TYPES)[number];
export const weighmentTypeSchema = z.enum(WEIGHMENT_TYPES);

/**
 * Void entries and void or split weighments are retired: they can't be voided, corrected or
 * downloaded again, and the database refuses both actions on them. Takes an entry or weighment
 * type; only weighments can be split.
 */
export function isRetiredRecordType(type: string | null | undefined): boolean {
  return type === "void" || type === "split";
}

const baseWeighmentFields = {
  id: z.int32().positive(),
  factory_id: z.int32().positive(),
  in_entry_id: z.int32().positive(),
  out_entry_id: z.int32().positive(),
  vehicle_number: z.string().min(1),
  gross: z.number().positive().max(MAX_WEIGHT),
  tare: z.number().nonnegative().max(MAX_WEIGHT),
  net: z.number().max(MAX_WEIGHT),
  /** Each entry's own reading; gross and tare alone don't say which came first once void. */
  in_weight: z.number().positive().max(MAX_WEIGHT),
  out_weight: z.number().positive().max(MAX_WEIGHT),
  type: weighmentTypeSchema,
  in_time: z.string(),
  out_time: z.string(),
  in_center_id: z.int32().positive(),
  in_center_name: z.string().min(1),
  out_center_id: z.int32().positive(),
  out_center_name: z.string().min(1),
  in_images: z.array(z.string()),
  out_images: z.array(z.string()),
  images: z.array(z.string()),
  changes: z.array(recordChangeSchema),
  created_at: z.string(),
  updated_at: z.string(),
};

export const automaticWeighmentSchema = z.strictObject({
  ...baseWeighmentFields,
  in_entry_created_at: z.string(),
  in_entry_updated_at: z.string(),
  out_entry_created_at: z.string(),
  out_entry_updated_at: z.string(),
});

export type AutomaticWeighment = z.infer<typeof automaticWeighmentSchema>;

export const manualWeighmentSchema = z.strictObject({
  ...baseWeighmentFields,
  in_creator_id: z.int32().positive(),
  in_creator_name: z.string().min(1),
  in_creator_username: z.string().min(1),
  in_creator_role: userRoleEnum,
  out_creator_id: z.int32().positive(),
  out_creator_name: z.string().min(1),
  out_creator_username: z.string().min(1),
  out_creator_role: userRoleEnum,
  in_entry_updated_at: z.string(),
  out_entry_updated_at: z.string(),
});

export type ManualWeighment = z.infer<typeof manualWeighmentSchema>;

export type Weighment = AutomaticWeighment | ManualWeighment;

export function isManualWeighment(weighment: Weighment): weighment is ManualWeighment {
  return "in_creator_id" in weighment;
}
