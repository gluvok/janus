import type * as z from "zod";

/** The SELECT list for a row schema, so a query reads exactly the columns the row's type has. */
export function selectColumns(schema: z.ZodObject): string {
  return Object.keys(schema.shape).join(", ");
}
