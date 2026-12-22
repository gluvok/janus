import * as z from "zod";
import { boundedNameSchema } from "../validation/helpers.ts";

const factoryNameSchema = boundedNameSchema("Factory name");

const receiptImagesPerRowSchema = z
  .int({ error: "Must be an integer" })
  .min(1, { error: "Must be at least 1" })
  .max(2, { error: "Cannot exceed 2" });

export const factorySchema = z.strictObject({
  id: z.int().positive({ error: "Factory ID must be a positive integer" }),
  name: factoryNameSchema,
  receipt_images_per_row: receiptImagesPerRowSchema,
  created_at: z.string(),
  updated_at: z.string(),
});

export const FACTORY_SELECT_PROJECTION =
  "id, name, receipt_images_per_row, created_at, updated_at" as const;

export const updateFactorySchema = z
  .strictObject({
    name: factoryNameSchema.optional(),
    receipt_images_per_row: receiptImagesPerRowSchema.optional(),
  })
  .refine((data) => data.name !== undefined || data.receipt_images_per_row !== undefined, {
    error: "At least one field must be provided to update",
  });

export const factoryFormSchema = factorySchema.pick({ name: true, receipt_images_per_row: true });

export type Factory = z.infer<typeof factorySchema>;
export type FactoryFormInput = z.infer<typeof factoryFormSchema>;

/** A freshly regenerated /api/v1 key, shown once, with the factory as it now stands. */
export interface RegeneratedApiKey {
  api_key: string;
  factory: Factory;
}
