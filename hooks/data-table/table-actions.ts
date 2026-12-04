import type {
  ColumnVisibilityState,
  PaginationState,
  SortingState,
  Updater,
} from "@tanstack/react-table";
import type { DateRange } from "react-day-picker";
import { replaceSearchParams, setOrDelete } from "@/lib/replace-search-params";
import { getDefaultTableState } from "@/lib/table/strategy";
import { NON_FILTER_KEYS, readTableQueryState, serializeSort } from "@/lib/table/url-state";
import { useDataTableStore } from "@/stores/data-table";

function resolveUpdater<T>(updaterOrValue: Updater<T>, previousValue: T): T {
  return typeof updaterOrValue === "function"
    ? (updaterOrValue as (old: T) => T)(previousValue)
    : updaterOrValue;
}

/**
 * Setters for one table, bound to its id. The query (search, filters, dates, sorting, page) is
 * written to the URL; column visibility and the hidden-filters toggle are saved per browser.
 * A change to what's shown goes back to the first page.
 */
export function tableActions(tableId: string) {
  const store = () => useDataTableStore.getState();
  const defaults = getDefaultTableState(tableId);
  const current = () => readTableQueryState(new URLSearchParams(window.location.search), tableId);

  const writeSorting = (sorting: SortingState) =>
    replaceSearchParams((params) => {
      const sort = serializeSort(sorting);
      setOrDelete(params, "sort", sort === serializeSort(defaults.sorting) ? undefined : sort);
      params.delete("page");
    });

  return {
    setSearch: (val: string) =>
      replaceSearchParams((params) => {
        setOrDelete(params, "search", val);
        params.delete("page");
      }),
    setFilter: (key: string, val: string) =>
      replaceSearchParams((params) => {
        setOrDelete(params, key, val === "all" ? undefined : val);
        params.delete("page");
      }),
    setDateRange: (range: DateRange | undefined) =>
      replaceSearchParams((params) => {
        setOrDelete(params, "from", range?.from?.toISOString());
        setOrDelete(params, "to", range?.from ? range.to?.toISOString() : undefined);
        params.delete("page");
      }),
    setSorting: (updater: Updater<SortingState>) =>
      writeSorting(resolveUpdater(updater, current().sorting)),
    removeSort: (columnId: string) =>
      writeSorting(current().sorting.filter((s) => s.id !== columnId)),
    resetSorting: () => writeSorting([]),
    setPagination: (updater: Updater<PaginationState>) => {
      const next = resolveUpdater(updater, current().pagination);
      replaceSearchParams((params) => {
        setOrDelete(params, "page", next.pageIndex > 0 ? String(next.pageIndex + 1) : undefined);
        setOrDelete(
          params,
          "pageSize",
          next.pageSize !== defaults.pagination.pageSize ? String(next.pageSize) : undefined,
        );
      });
    },
    setColumnVisibility: (updater: Updater<ColumnVisibilityState>) =>
      store().setTableColumnVisibility(tableId, updater),
    setFiltersHidden: (hidden: boolean) => store().setTableFiltersHidden(tableId, hidden),
    resetAllFilters: () =>
      replaceSearchParams((params) => {
        // A copy: deleting while iterating the live params would skip keys.
        for (const key of Array.from(params.keys())) {
          if (!NON_FILTER_KEYS.has(key)) params.delete(key);
        }
        for (const key of ["search", "from", "to", "page"]) params.delete(key);
      }),
  };
}
