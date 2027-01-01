import * as z from "zod";
import { boundedNameSchema, emailSchema } from "../validation/helpers.ts";

const factoryNameSchema = boundedNameSchema("Name");

export const factoryEmailSchema = emailSchema(254);

const receiptImagesPerRowSchema = z
  .int({ error: "Enter a whole number." })
  .min(1, { error: "Choose 1 or 2 photos per row." })
  .max(2, { error: "Choose 1 or 2 photos per row." });

/** Matches the CHECK on factories.pairing_wait_hours. */
const PAIRING_WAIT_ERROR = "Enter whole hours, from 1 to 168.";
const pairingWaitHoursSchema = z
  .int({ error: PAIRING_WAIT_ERROR })
  .min(1, { error: PAIRING_WAIT_ERROR })
  .max(168, { error: PAIRING_WAIT_ERROR });

export const factorySchema = z.strictObject({
  id: z.int32().positive({ error: "Factory ID must be a positive integer." }),
  name: factoryNameSchema,
  email: factoryEmailSchema.nullable(),
  receipt_images_per_row: receiptImagesPerRowSchema,
  pairing_wait_hours: pairingWaitHoursSchema,
  created_at: z.string(),
  updated_at: z.string(),
});

// Literal string so Supabase's PostgREST parser infers the selected row shape.
export const FACTORY_SELECT_PROJECTION =
  "id, name, email, receipt_images_per_row, pairing_wait_hours, created_at, updated_at";

export const updateFactorySchema = z
  .strictObject({
    name: factoryNameSchema.optional(),
    // Blank turns slip emails off, which the database stores as no address.
    email: z.union([factoryEmailSchema, z.literal("").transform(() => null), z.null()]).optional(),
    receipt_images_per_row: receiptImagesPerRowSchema.optional(),
    pairing_wait_hours: pairingWaitHoursSchema.optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.email !== undefined ||
      data.receipt_images_per_row !== undefined ||
      data.pairing_wait_hours !== undefined,
    {
      error: "At least one field must be provided to update",
    },
  );

export const factoryFormSchema = factorySchema
  .pick({ name: true, receipt_images_per_row: true, pairing_wait_hours: true })
  .extend({ email: z.union([factoryEmailSchema, z.literal("")]) });

export type Factory = z.infer<typeof factorySchema>;
export type FactoryFormInput = z.infer<typeof factoryFormSchema>;

/** A freshly regenerated /api/v1 key, shown once, with the factory as it now stands. */
export interface RegeneratedApiKey {
  api_key: string;
  factory: Factory;
}
