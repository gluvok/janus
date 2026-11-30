/**
 * @file app/weighments/types.ts
 * @description Type definitions for Automatic and Manual Weighments domain models matching schema.sql views.
 */

import { z } from "zod";
import { userRoleEnum } from "../users/types.ts";
import { correctPlateSchema } from "../../lib/validation/helpers.ts";
import { imageFilesSchema } from "../../lib/validation/images.ts";

export const WEIGHMENT_TYPES = ["inbound", "outbound", "void"] as const;
export type WeighmentType = (typeof WEIGHMENT_TYPES)[number];
export const weighmentTypeSchema = z.enum(WEIGHMENT_TYPES);

export const MAX_WEIGHT = 99_999_999.99;

const baseWeighmentFields = {
  id: z.int32().positive(),
  factory_id: z.int32().positive(),
  in_entry_id: z.int32().positive(),
  out_entry_id: z.int32().positive(),
  vehicle_number: z.string().min(1),
  gross: z.number().positive().max(MAX_WEIGHT),
  tare: z.number().nonnegative().max(MAX_WEIGHT),
  net: z.number().max(MAX_WEIGHT),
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
  created_at: z.string(),
  updated_at: z.string(),
};

export const automaticWeighmentSchema = z
  .object({
    ...baseWeighmentFields,
    in_entry_created_at: z.string(),
    in_entry_updated_at: z.string(),
    out_entry_created_at: z.string(),
    out_entry_updated_at: z.string(),
  })
  .strict();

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
  in_entry_created_at,
  in_entry_updated_at,
  out_entry_created_at,
  out_entry_updated_at,
  created_at,
  updated_at
` as const;

export const manualWeighmentSchema = z
  .object({
    ...baseWeighmentFields,
    in_creator_id: z.int32().positive(),
    in_creator_name: z.string().min(1),
    in_creator_username: z.string().min(1),
    in_creator_role: userRoleEnum,
    out_creator_id: z.int32().positive(),
    out_creator_name: z.string().min(1),
    out_creator_username: z.string().min(1),
    out_creator_role: userRoleEnum,
  })
  .strict();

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
  created_at,
  updated_at
` as const;

export const createManualWeighmentSchema = z
  .object({
    vehicle_number: correctPlateSchema,
    in_center_id: z.int32().positive({ error: "Select the in center." }),
    out_center_id: z.int32().positive({ error: "Select the out center." }),
    in_weight: z
      .number({ error: "Enter the in weight." })
      .positive({
        error: "Weight must be greater than 0.",
      })
      .max(MAX_WEIGHT, {
        error: "Weight must not exceed 99,999,999.99.",
      }),
    out_weight: z
      .number({ error: "Enter the out weight." })
      .positive({
        error: "Weight must be greater than 0.",
      })
      .max(MAX_WEIGHT, {
        error: "Weight must not exceed 99,999,999.99.",
      }),
    in_images: imageFilesSchema,
    out_images: imageFilesSchema,
  })
  .strict()
  .refine((v) => v.in_weight !== v.out_weight, {
    error: "In and out weights must differ.",
    path: ["out_weight"],
  });

export type CreateManualWeighmentInput = z.infer<typeof createManualWeighmentSchema>;

export type AnyWeighment = AutomaticWeighment | ManualWeighment;
export type Weighment = AnyWeighment;
