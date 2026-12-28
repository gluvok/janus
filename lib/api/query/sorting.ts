import "server-only";
import { pageRange, type PaginationParams } from "./pagination";

export interface SortRule<T extends string = string> {
  col: T;
  ascending: boolean;
}

const SORT_PAIR_SEPARATOR = /[.:]/;

/**
 * Reads `sort=col.asc,col.desc`. Unknown columns are dropped rather than rejected, so stale saved
 * table state still loads; `none` means unsorted, and nothing usable means `defaultSort`.
 */
export function parseSorting<T extends string>(
  searchParams: URLSearchParams,
  allowedColumns: readonly T[],
  defaultSort: SortRule<T>,
): SortRule<T>[] {
  const requested = searchParams.get("sort")?.trim();
  if (requested === "none") return [];
  const isAllowed = (col: string): col is T => (allowedColumns as readonly string[]).includes(col);
  const rules = (requested ?? "").split(",").flatMap((part) => {
    const [col = "", dir] = part.split(SORT_PAIR_SEPARATOR).map((piece) => piece.trim());
    return isAllowed(col) ? [{ col, ascending: dir?.toLowerCase() !== "desc" }] : [];
  });
  return rules.length > 0 ? rules : [defaultSort];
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
    : [...sortRules, { col: "id", ascending: sortRules[0]?.ascending ?? false }];
  return applySorting(query, stableRules).range(...pageRange(pagination));
}
