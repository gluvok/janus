import * as z from "zod";
import { boundedNameSchema } from "../validation/helpers.ts";

export const centerNameSchema = boundedNameSchema("Center name");

const centerIdSchema = z.int32().positive({ error: "Center ID must be a positive integer" });

export const centerSchema = z.strictObject({
  id: centerIdSchema,
  name: centerNameSchema,
  created_at: z.string(),
  updated_at: z.string(),
});

export const updateCenterSchema = z.strictObject({
  id: centerIdSchema,
  name: centerNameSchema,
});

export const regenerateCenterKeySchema = z.strictObject({ id: centerIdSchema });

export type Center = z.infer<typeof centerSchema>;
export type UpdateCenterInput = z.infer<typeof updateCenterSchema>;

/** A center's new device key, returned only when it is regenerated. */
export interface RegeneratedCenterKey {
  api_key: string;
}
