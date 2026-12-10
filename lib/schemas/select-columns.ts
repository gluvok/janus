import type * as z from "zod";

/** The SELECT list for a row schema, so the query and the parser can't drift apart. */
export function selectColumns(schema: z.ZodObject): string {
  return Object.keys(schema.shape).join(", ");
}
