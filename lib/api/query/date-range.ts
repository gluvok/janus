import "server-only";
import * as z from "zod";

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const isDateOnly = (value: string) => DATE_ONLY_REGEX.test(value);

/** The last moment of a date-only `to`: created_at holds microseconds. */
export const endOfDay = (date: string) => `${date}T23:59:59.999999Z`;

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
      updated = updated.lte(
        "created_at",
        isDateOnly(toParam) ? endOfDay(toParam) : parsed.data.toISOString(),
      );
    }
  }

  return updated;
}
