import * as z from "zod";
import { correctPlateSchema } from "../../validation/helpers.ts";
import { imageFilesSchema } from "../../validation/images.ts";
import { manualWeightSchema } from "../../validation/weights.ts";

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
