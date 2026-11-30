/**
 * @file lib/api-query-params.ts
 * @description Parameter parsing, Zod schemas, date range validation, and pagination metadata
 * utilities for API query strings.
 */

import { z } from "zod";

export interface PaginationParams {
  page: number;
  pageSize: number;
  offset: number;
}

export interface SortRule<T extends string = string> {
  col: T;
  ascending: boolean;
}

export interface PaginatedResult<T> {
  data: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(100).catch(15),
});

export const dateQuerySchema = z.string().trim().pipe(z.coerce.date());

/**
 * Parses and validates pagination parameters from URL search params using Zod.
 * Automatically coerces and clamps page (>= 1) and pageSize ([1, 100]), falling back to defaults.
 */
export function parsePagination(searchParams: URLSearchParams): PaginationParams {
  const { page, pageSize } = paginationQuerySchema.parse({
    page: searchParams.get("page") ?? undefined,
    pageSize: searchParams.get("pageSize") ?? undefined,
  });

  return { page, pageSize, offset: (page - 1) * pageSize };
}

/**
 * Creates a reusable Zod schema to parse and validate multi-column sort queries.
 */
export function createSortRulesSchema<T extends string>(allowedColumns: readonly T[]) {
  const allowedSet = new Set<string>(allowedColumns);
  return z.string().transform((val) => {
    const rules: SortRule<T>[] = [];
    const parts = val.split(",");
    for (const part of parts) {
      const [colName, dir] = part.split(/[.:]/);
      const trimmedCol = colName?.trim() as T;
      if (allowedSet.has(trimmedCol)) {
        const isAsc = dir?.trim().toLowerCase() !== "desc";
        rules.push({
          col: trimmedCol,
          ascending: isAsc,
        });
      }
    }
    return rules;
  });
}

/**
 * Parses multi-column sorting parameters from URL search params (e.g. "?sort=col1.asc,col2.desc") using Zod.
 * Validates each requested column against an allowed whitelist and applies the explicit default fallback if empty.
 */
export function parseSorting<T extends string>(
  searchParams: URLSearchParams,
  allowedColumns: readonly T[],
  defaultSort: SortRule<T>,
): SortRule<T>[] {
  const requestedSort = searchParams.get("sort")?.trim();
  if (requestedSort === "none") {
    return [];
  }
  if (requestedSort) {
    const schema = createSortRulesSchema(allowedColumns);
    const parsed = schema.safeParse(requestedSort);
    if (parsed.success && parsed.data.length > 0) {
      return parsed.data;
    }
  }

  return [defaultSort];
}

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

/**
 * Formats a standardized JSON response envelope with data and pagination metadata.
 */
export function formatPaginatedResponse<T>(
  data: T[] | null | undefined,
  count: number | null | undefined,
  pagination: PaginationParams,
): PaginatedResult<T> {
  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pagination.pageSize));

  return {
    data: data ?? [],
    totalCount,
    page: pagination.page,
    pageSize: pagination.pageSize,
    totalPages,
  };
}

/**
 * Sanitizes raw search text before interpolating into PostgREST `.or()` filter strings.
 * Strips PostgREST filter delimiters and escapes SQL LIKE wildcards.
 */
export function sanitizePostgrestSearch(rawSearch: string): string {
  return rawSearch
    .replace(/[,()\\"*]/g, "")
    .replace(/[\r\n\t\0]/g, " ")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .trim();
}
