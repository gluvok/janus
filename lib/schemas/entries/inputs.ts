import * as z from "zod";
import { correctPlateSchema } from "../../validation/helpers.ts";
import { imageFilesSchema } from "../../validation/images.ts";
import { MAX_WEIGHT, manualWeightSchema } from "../../validation/weights.ts";
import { NO_PLATE_DETECTED } from "./schemas.ts";

export const createManualEntrySchema = z.strictObject({
  vehicle_number: correctPlateSchema,
  center_id: z.int32().positive({ error: "Select a center." }),
  weight: manualWeightSchema("Enter the weight."),
  images: imageFilesSchema,
});

export type CreateManualEntryInput = z.infer<typeof createManualEntrySchema>;

export const postAutomaticEntrySchema = z.strictObject({
  vehicle_number: correctPlateSchema
    .nullable()
    .optional()
    .transform((value) => value ?? NO_PLATE_DETECTED),
  weight: z.number().positive().max(MAX_WEIGHT),
  images: imageFilesSchema.default([]),
});
