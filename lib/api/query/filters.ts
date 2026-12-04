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

export function applyCommaSeparatedEnumFilter<T extends string>(
  query: TableQuery,
  paramValue: string | null | undefined,
  column: string,
  schema: z.ZodType<T>,
): TableQuery {
  const trimmed = paramValue?.trim();
  if (!trimmed || trimmed === "all") return query;
  const values = trimmed
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => schema.safeParse(s))
    .filter((r): r is { success: true; data: T } => r.success)
    .map((r) => r.data);
  if (values.length === 1) {
    return query.eq(column, values[0]);
  }
  if (values.length > 1) {
    return query.in(column, values);
  }
  return query;
}

const dateQuerySchema = z.string().trim().pipe(z.coerce.date());

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Applies optional 'from' and 'to' date range filters to a Supabase query with Zod validation.
 * Preserves explicit ISO timestamps sent by the browser; expands date-only YYYY-MM-DD 'to' values
 * to end-of-day UTC (23:59:59.999Z) for inclusive matching.
 */
export function applyDateRange<
  TQuery extends {
    gte(col: string, val: string): TQuery;
    lte(col: string, val: string): TQuery;
  },
>(query: TQuery, searchParams: URLSearchParams): TQuery {
  let updated = query;
  const fromParam = searchParams.get("from")?.trim();
  if (fromParam) {
    const parsed = dateQuerySchema.safeParse(fromParam);
    if (parsed.success) {
      updated = updated.gte("created_at", parsed.data.toISOString());
    }
  }

  const toParam = searchParams.get("to")?.trim();
  if (toParam) {
    const parsed = dateQuerySchema.safeParse(toParam);
    if (parsed.success) {
      const toDate = new Date(parsed.data);
      if (DATE_ONLY_REGEX.test(toParam)) {
        toDate.setUTCHours(23, 59, 59, 999);
      }
      updated = updated.lte("created_at", toDate.toISOString());
    }
  }

  return updated;
}
