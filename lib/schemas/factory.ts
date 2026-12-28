import * as z from "zod";
import { boundedNameSchema } from "../validation/helpers.ts";

const factoryNameSchema = boundedNameSchema("Factory name");

export const factoryEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(
    z
      .email({ error: "Enter a valid email address" })
      .max(254, { error: "Email address must not exceed 254 characters" }),
  );

const receiptImagesPerRowSchema = z
  .int({ error: "Must be an integer" })
  .min(1, { error: "Must be at least 1" })
  .max(2, { error: "Cannot exceed 2" });

export const factorySchema = z.strictObject({
  id: z.int().positive({ error: "Factory ID must be a positive integer" }),
  name: factoryNameSchema,
  email: factoryEmailSchema.nullable(),
  receipt_images_per_row: receiptImagesPerRowSchema,
  created_at: z.string(),
  updated_at: z.string(),
});

export const FACTORY_SELECT_PROJECTION =
  "id, name, email, receipt_images_per_row, created_at, updated_at" as const;

export const updateFactorySchema = z
  .strictObject({
    name: factoryNameSchema.optional(),
    email: factoryEmailSchema.optional(),
    receipt_images_per_row: receiptImagesPerRowSchema.optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.email !== undefined ||
      data.receipt_images_per_row !== undefined,
    {
      error: "At least one field must be provided to update",
    },
  );

export const factoryFormSchema = factorySchema
  .pick({ name: true, receipt_images_per_row: true })
  .extend({ email: factoryEmailSchema });

export type Factory = z.infer<typeof factorySchema>;
export type FactoryFormInput = z.infer<typeof factoryFormSchema>;

/** A freshly regenerated /api/v1 key, shown once, with the factory as it now stands. */
export interface RegeneratedApiKey {
  api_key: string;
  factory: Factory;
}
