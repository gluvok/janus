import "server-only";
import * as z from "zod";

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const isDateOnly = (value: string) => DATE_ONLY_REGEX.test(value);

/**
 * The first moment after a date-only `to`. created_at holds microseconds, so ending a day at
 * 23:59:59.999 would miss its last 0.999 ms; `< next day` keeps every moment of it.
 */
export function dayAfter(date: string): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString();
}

const dateQuerySchema = z.string().trim().pipe(z.coerce.date());

/**
 * The table reads' optional `from` and `to` on created_at. The browser sends exact ISO
 * timestamps; a date-only `to` covers that whole UTC day. An unparsable value is ignored, so
 * stale saved table state still loads.
 */
export function applyDateRange<
  TQuery extends {
    gte(col: string, val: string): TQuery;
    lte(col: string, val: string): TQuery;
    lt(col: string, val: string): TQuery;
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
      updated = isDateOnly(toParam)
        ? updated.lt("created_at", dayAfter(toParam))
        : updated.lte("created_at", parsed.data.toISOString());
    }
  }

  return updated;
}
