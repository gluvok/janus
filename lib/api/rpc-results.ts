import "server-only";
import * as z from "zod";
import { entryTypeSchema } from "@/lib/schemas/entries";
import { internalError } from "./errors";

const rowId = z.int32().positive();

/**
 * create_automatic_entry, create_manual_entry, and automatic_entry_replay for a reading that is
 * already stored. `created` is false when the idempotency key was used before.
 */
export const entryResultSchema = z.object({
  entry_id: rowId,
  type: entryTypeSchema,
  weighment_id: rowId.nullable(),
  created: z.boolean(),
});

/**
 * create_manual_weighment. It saves nothing and answers with `open_entry_id` when the vehicle has
 * an open manual entry that the request didn't say to keep.
 */
export const manualWeighmentResultSchema = z.union([
  z.object({
    weighment_id: rowId,
    in_entry_id: rowId,
    out_entry_id: rowId,
    created: z.boolean(),
  }),
  z.object({ open_entry_id: rowId }),
]);

/** correct_automatic_entry_plate and correct_automatic_weighment_plate */
export const plateCorrectionResultSchema = z.object({
  weighment_ids: z.array(rowId),
  split_weighment_ids: z.array(rowId),
});

/**
 * Checks what a database function returned. A missing or unexpected answer is an internal error
 * with no Postgres code: the function may have run, so withUploadedImages keeps the photos.
 */
export function parseRpcResult<T extends z.ZodType>(
  schema: T,
  data: unknown,
  context: string,
): z.output<T> {
  const result = schema.safeParse(data);
  if (!result.success) internalError(`${context} returned an unexpected result`, result.error);
  return result.data;
}
