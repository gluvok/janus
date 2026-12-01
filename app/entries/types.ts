import { z } from "zod";
import { userRoleEnum } from "../users/types.ts";
import { MAX_WEIGHT, weighmentTypeSchema } from "../weighments/types.ts";
import { recordChangeSchema } from "../changelog/types.ts";
import { changeReasonSchema, correctPlateSchema } from "../../lib/validation/helpers.ts";
import { imageFilesSchema, MAX_IMAGES_PER_READING } from "../../lib/validation/images.ts";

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
  changelogs: z.array(recordChangeSchema),
  created_at: z.string(),
  updated_at: z.string(),
};

export const automaticEntrySchema = z.strictObject({
  ...baseEntryFields,
});

export type AutomaticEntry = z.infer<typeof automaticEntrySchema>;

export const AUTOMATIC_ENTRY_SELECT_PROJECTION = `
  id,
  factory_id,
  center_id,
  center_name,
  vehicle_number,
  weight,
  type,
  weighment_id,
  weighment_type,
  linked_entry_id,
  weighment_created_at,
  weighment_updated_at,
  linked_entry_created_at,
  linked_entry_updated_at,
  linked_entry_vehicle_number,
  linked_entry_weight,
  linked_entry_center_id,
  linked_entry_center_name,
  images,
  changelogs,
  created_at,
  updated_at
` as const;

export const manualEntrySchema = z.strictObject({
  ...baseEntryFields,
  creator_id: z.int32().positive(),
  creator_name: z.string().min(1),
  creator_username: z.string().min(1),
  creator_role: userRoleEnum,
});

export type ManualEntry = z.infer<typeof manualEntrySchema>;

export const MANUAL_ENTRY_SELECT_PROJECTION = `
  id,
  factory_id,
  center_id,
  center_name,
  creator_id,
  creator_name,
  creator_username,
  creator_role,
  vehicle_number,
  weight,
  type,
  weighment_id,
  weighment_type,
  linked_entry_id,
  weighment_created_at,
  weighment_updated_at,
  linked_entry_created_at,
  linked_entry_updated_at,
  linked_entry_vehicle_number,
  linked_entry_weight,
  linked_entry_center_id,
  linked_entry_center_name,
  images,
  changelogs,
  created_at,
  updated_at
` as const;

export const createManualEntrySchema = z.strictObject({
  vehicle_number: correctPlateSchema,
  center_id: z.int32().positive({ error: "Select a center." }),
  weight: z
    .number({ error: "Enter the weight." })
    .positive({
      error: "Weight must be greater than 0.",
    })
    .max(MAX_WEIGHT, {
      error: "Weight must not exceed 99,999,999.99.",
    }),
  images: imageFilesSchema,
});

export type CreateManualEntryInput = z.infer<typeof createManualEntrySchema>;

export const postAutomaticEntrySchema = z.strictObject({
  vehicle_number: correctPlateSchema
    .nullable()
    .optional()
    .transform((value) => value ?? NO_PLATE_DETECTED),
  weight: z.number().positive().max(MAX_WEIGHT),
  images: z
    .array(z.string().trim().min(1, { error: "Image URL or path must not be empty." }))
    .max(MAX_IMAGES_PER_READING, {
      error: `Up to ${MAX_IMAGES_PER_READING} photos per reading.`,
    })
    .default([]),
});

export type PostAutomaticEntryInput = z.infer<typeof postAutomaticEntrySchema>;

export const voidRecordSchema = z.strictObject({
  id: z.int32().positive({ error: "Record ID must be a positive integer" }),
  reason: changeReasonSchema,
});
export type VoidRecordInput = z.infer<typeof voidRecordSchema>;
