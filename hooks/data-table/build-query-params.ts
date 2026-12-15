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
 * The query string for a table read. With no sort, `sort=none` asks for the server's own order
 * rather than its default sort.
 */
export function buildQueryParams({
  pagination,
  sorting,
  search,
  from,
  to,
  filters,
}: TableQueryState): Record<string, unknown> {
  return {
    page: pagination.pageIndex + 1,
    page_size: pagination.pageSize,
    sort:
      sorting.length > 0
        ? sorting.map((s) => `${s.id}.${s.desc ? "desc" : "asc"}`).join(",")
        : "none",
    ...(search && { search }),
    ...(from && { from }),
    ...(to && { to }),
    ...filters,
  };
}
