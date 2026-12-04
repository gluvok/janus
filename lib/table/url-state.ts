import type { PaginationState, SortingState } from "@tanstack/react-table";
import { getDefaultTableState } from "./strategy";

/**
 * A table's query (search, filters, dates, sorting, page) as it lives in the page URL, so a
 * view can be shared or reloaded and the server can read it. The keys are the table API's own
 * params: `page`, `pageSize`, `sort`, `search`, `from`, `to`, and one per filter. `mode`
 * belongs to the page.
 */
export interface TableQueryState {
  search: string;
  dateRange: { from?: string; to?: string } | undefined;
  sorting: SortingState;
  pagination: PaginationState;
  filters: Record<string, string>;
}

interface ReadableParams {
  get(key: string): string | null;
  forEach(callback: (value: string, key: string) => void): void;
}

/** Keys that aren't filters. */
export const NON_FILTER_KEYS = new Set([
  "page",
  "pageSize",
  "sort",
  "search",
  "from",
  "to",
  "mode",
]);

/** No sort at all is `sort=none`: an absent param means the table's default sort. */
export function serializeSort(sorting: SortingState): string {
  return sorting.length > 0
    ? sorting.map((s) => `${s.id}.${s.desc ? "desc" : "asc"}`).join(",")
    : "none";
}

function parseSort(value: string | null, fallback: SortingState): SortingState {
  if (value === null) return fallback;
  if (value === "none") return [];
  const sorting = value.split(",").flatMap((part) => {
    const [id, direction] = part.split(".");
    return id && (direction === "asc" || direction === "desc")
      ? [{ id, desc: direction === "desc" }]
      : [];
  });
  return sorting.length > 0 ? sorting : fallback;
}

function parsePositiveInt(value: string | null): number | undefined {
  const parsed = Number(value);
  return value !== null && Number.isInteger(parsed) && parsed >= 1 ? parsed : undefined;
}

export function readTableQueryState(params: ReadableParams, tableId: string): TableQueryState {
  const defaults = getDefaultTableState(tableId);
  const filters: Record<string, string> = {};
  params.forEach((value, key) => {
    if (value && !NON_FILTER_KEYS.has(key)) filters[key] = value;
  });
  const from = params.get("from") || undefined;
  const to = params.get("to") || undefined;

  return {
    search: params.get("search") ?? "",
    dateRange: from ? { from, to } : undefined,
    sorting: parseSort(params.get("sort"), defaults.sorting),
    pagination: {
      pageIndex: (parsePositiveInt(params.get("page")) ?? 1) - 1,
      pageSize: parsePositiveInt(params.get("pageSize")) ?? defaults.pagination.pageSize,
    },
    filters,
  };
}

/** The table API's query params for a state. Server prefetch and the browser share it. */
export function toTableApiParams(state: TableQueryState): Record<string, unknown> {
  return {
    page: state.pagination.pageIndex + 1,
    pageSize: state.pagination.pageSize,
    sort: serializeSort(state.sorting),
    ...(state.search && { search: state.search }),
    ...(state.dateRange?.from && { from: state.dateRange.from }),
    ...(state.dateRange?.to && { to: state.dateRange.to }),
    ...state.filters,
  };
}
