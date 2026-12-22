import "server-only";
import * as z from "zod";
import type { supabase } from "@/lib/supabase";

/** A filterable read of one table or view, as `supabase.from(...).select(...)` returns it. */
export type TableQuery = ReturnType<ReturnType<typeof supabase.from>["select"]>;

const commaSeparatedIdsSchema = z
  .string()
  .transform((val) =>
    val
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n) && n > 0),
  )
  .pipe(z.array(z.int32().positive()));

/**
 * The ids an id filter asks for: null when no filter was sent, and an empty list, which
 * matches no row, when one was sent but holds no usable id.
 */
export function parseIdFilter(paramValue: string | null | undefined): number[] | null {
  const trimmed = paramValue?.trim();
  if (!trimmed || trimmed === "all") return null;
  const parsed = commaSeparatedIdsSchema.safeParse(trimmed);
  return parsed.success ? parsed.data : [];
}

export function applyCommaSeparatedIdFilter(
  query: TableQuery,
  paramValue: string | null | undefined,
  column: string,
): TableQuery {
  const ids = parseIdFilter(paramValue);
  return ids === null ? query : query.in(column, ids);
}

export function applyCommaSeparatedEnumFilter(
  query: TableQuery,
  paramValue: string | null | undefined,
  column: string,
  allowed: readonly string[],
): TableQuery {
  const trimmed = paramValue?.trim();
  if (!trimmed || trimmed === "all") return query;
  const values = trimmed
    .split(",")
    .map((s) => s.trim())
    .filter((s) => allowed.includes(s));
  if (values.length === 1) {
    return query.eq(column, values[0]);
  }
  if (values.length > 1) {
    return query.in(column, values);
  }
  return query;
}
