import "server-only";
import * as z from "zod";
import type { PaginationParams } from "./pagination";

export interface SortRule<T extends string = string> {
  col: T;
  ascending: boolean;
}

/**
 * Parses "col.asc,col.desc", keeping only the allowed columns.
 */
function createSortRulesSchema<T extends string>(allowedColumns: readonly T[]) {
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

export function applySorting<
  TQuery extends {
    order(col: string, opts: { ascending: boolean; nullsFirst?: boolean }): TQuery;
  },
>(query: TQuery, sortRules: readonly SortRule<string>[]): TQuery {
  let updated = query;
  for (const rule of sortRules) {
    // Empty values sort last in both directions (PostgREST puts them first when descending).
    updated = updated.order(rule.col, { ascending: rule.ascending, nullsFirst: false });
  }
  return updated;
}

export function applySortingAndPagination<
  TQuery extends {
    order(col: string, opts: { ascending: boolean; nullsFirst?: boolean }): TQuery;
    range(from: number, to: number): TQuery;
  },
>(query: TQuery, sortRules: readonly SortRule<string>[], pagination: PaginationParams): TQuery {
  // Ties (or no sort at all) would come back in any order, so pages could repeat or skip rows:
  // the unique id always breaks them.
  const stableRules = sortRules.some((rule) => rule.col === "id")
    ? sortRules
    : [...sortRules, { col: "id", ascending: false }];
  return applySorting(query, stableRules).range(
    pagination.offset,
    pagination.offset + pagination.pageSize - 1,
  );
}
