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
  // A misread plate must not cost the reading its weight and photos: staff correct it later.
  vehicle_number: correctPlateSchema.catch(NO_PLATE_DETECTED),
  // Rounded as the database stores it, so a weight that would become 0.00 is refused here.
  weight: z
    .number()
    .transform((weight) => Math.round(weight * 100) / 100)
    .pipe(z.number().min(0.01).max(MAX_WEIGHT)),
  images: imageFilesSchema.default([]),
});
