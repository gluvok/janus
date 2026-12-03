import * as z from "zod";
import { changeReasonSchema } from "./helpers.ts";

export const voidRecordSchema = z.strictObject({
  id: z.int32().positive({ error: "Record ID must be a positive integer" }),
  reason: changeReasonSchema,
});
