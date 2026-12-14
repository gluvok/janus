// Device ingest form parsing, ported from the migration (lib/schemas/entries/inputs.ts:16-23 and
// app/api/entries/automatic/route.ts:28-35). Called by ingest.ts (parseEntryForm) after the
// multipart body is read; errors are the first zod issue message, as in lib/api/request.ts.
import * as z from "zod";

import { NO_PLATE } from "../../db/schema/columns.ts";
import { getFormFiles, imageFilesSchema } from "./images.ts";
import { correctPlateSchema } from "./plate.ts";

export const MAX_WEIGHT = 99_999_999.99;

export const postAutomaticEntrySchema = z.strictObject({
  vehicle_number: correctPlateSchema
    .nullable()
    .optional()
    .transform((value) => value ?? NO_PLATE),
  weight: z.number().positive().max(MAX_WEIGHT),
  images: imageFilesSchema.default([]),
});

export type EntryInput = z.output<typeof postAutomaticEntrySchema>;

export type ParseEntryFormResult = { ok: true; value: EntryInput } | { ok: false; error: string };

export function parseEntryForm(form: FormData): ParseEntryFormResult {
  const plate = form.get("vehicle_number");
  const parsed = postAutomaticEntrySchema.safeParse({
    // A blank field means no plate was read, the same as leaving the field out.
    vehicle_number: typeof plate === "string" && plate.trim() === "" ? null : plate,
    weight: Number(form.get("weight")),
    images: getFormFiles(form, "images"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Validation failed" };
  }
  return { ok: true, value: parsed.data };
}
