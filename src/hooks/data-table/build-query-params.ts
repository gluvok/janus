import type { PaginationState, SortingState } from "@tanstack/react-table";

interface TableQueryState {
  pagination: PaginationState;
  sorting: SortingState;
  search: string;
  from: string | undefined;
  to: string | undefined;
  filters: Record<string, string>;
}

/**
 * The query string for a table read, every value a string as typed fetch's `query` takes. With
 * no sort, `sort=none` asks for the server's own order rather than its default sort. A filter
 * that is empty or `"all"` sends no key.
 */
export function buildQueryParams({
  pagination,
  sorting,
  search,
  from,
  to,
  filters,
}: TableQueryState): Record<string, string> {
  return {
    page: String(pagination.pageIndex + 1),
    page_size: String(pagination.pageSize),
    sort:
      sorting.length > 0
        ? sorting.map((s) => `${s.id}.${s.desc ? "desc" : "asc"}`).join(",")
        : "none",
    ...(search && { search }),
    ...(from && { from }),
    ...(to && { to }),
    ...Object.fromEntries(
      Object.entries(filters).filter(([, value]) => value !== "" && value !== "all"),
    ),
  };
}
