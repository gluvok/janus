import * as z from "zod";
import { userRoleEnum } from "../users/types.ts";
import { recordChangeSchema } from "../changelog/record-change.ts";
import { correctPlateSchema } from "../../lib/validation/helpers.ts";
import { imageFilesSchema } from "../../lib/validation/images.ts";

export const WEIGHMENT_TYPES = ["inbound", "outbound", "void"] as const;
export type WeighmentType = (typeof WEIGHMENT_TYPES)[number];
export const weighmentTypeSchema = z.enum(WEIGHMENT_TYPES);

export const MAX_WEIGHT = 99_999_999.99;

/** A weight typed into a manual form; `requiredError` is shown when the field is left empty. */
export function manualWeightSchema(requiredError: string) {
  // The database keeps two decimals; more would be rounded after the checks here ran.
  return z
    .number({ error: requiredError })
    .positive({ error: "Weight must be greater than 0." })
    .max(MAX_WEIGHT, { error: "Weight must not exceed 99,999,999.99." })
    .refine((weight) => Number(weight.toFixed(2)) === weight, {
      error: "Weight can have at most 2 decimal places.",
    });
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
  changelogs: z.array(recordChangeSchema),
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

export const AUTOMATIC_WEIGHMENT_SELECT_PROJECTION = `
  id,
  factory_id,
  in_entry_id,
  out_entry_id,
  vehicle_number,
  gross,
  tare,
  net,
  in_weight,
  out_weight,
  type,
  in_time,
  out_time,
  in_center_id,
  in_center_name,
  out_center_id,
  out_center_name,
  in_images,
  out_images,
  images,
  changelogs,
  in_entry_created_at,
  in_entry_updated_at,
  out_entry_created_at,
  out_entry_updated_at,
  created_at,
  updated_at
` as const;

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

export const MANUAL_WEIGHMENT_SELECT_PROJECTION = `
  id,
  factory_id,
  in_entry_id,
  out_entry_id,
  vehicle_number,
  gross,
  tare,
  net,
  in_weight,
  out_weight,
  type,
  in_time,
  out_time,
  in_center_id,
  in_center_name,
  out_center_id,
  out_center_name,
  in_creator_id,
  in_creator_name,
  in_creator_username,
  in_creator_role,
  out_creator_id,
  out_creator_name,
  out_creator_username,
  out_creator_role,
  in_images,
  out_images,
  images,
  changelogs,
  in_entry_updated_at,
  out_entry_updated_at,
  created_at,
  updated_at
` as const;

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

export type Weighment = AutomaticWeighment | ManualWeighment;
