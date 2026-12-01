import { z } from "zod";

export const centerNameSchema = z
  .string()
  .trim()
  .min(3, { error: "Center name must be at least 3 characters" })
  .max(50, { error: "Center name must not exceed 50 characters" });

export const centerSchema = z.strictObject({
  id: z.int32().positive({ error: "Center ID must be a positive integer" }),
  name: centerNameSchema,
  factory_id: z.int32().positive({ error: "Factory ID must be a positive integer" }).optional(),
  api_key: z.string().min(1, { error: "API key cannot be empty" }).optional(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const updateCenterSchema = z.strictObject({
  id: z.int32().positive({ error: "Center ID must be a positive integer" }),
  name: centerNameSchema,
});

export type Center = z.infer<typeof centerSchema>;
export type UpdateCenterInput = z.infer<typeof updateCenterSchema>;
