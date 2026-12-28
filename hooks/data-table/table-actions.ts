import type {
  ColumnVisibilityState,
  PaginationState,
  SortingState,
  Updater,
} from "@tanstack/react-table";
import type { DateRange } from "react-day-picker";
import { toStoredRange } from "@/lib/table/date-range";
import { useDataTableStore } from "@/stores/data-table";

/** Setters for one table's saved state (search, filters, sorting, paging), bound to its id. */
export function tableActions(tableId: string) {
  return {
    setSearch: (val: string) => useDataTableStore.getState().setTableSearch(tableId, val),
    setFilter: (key: string, val: string, options?: { keepPage?: boolean }) =>
      useDataTableStore.getState().setTableFilter(tableId, key, val, options),
    setDateRange: (range: DateRange | undefined) =>
      useDataTableStore.getState().setTableDateRange(tableId, toStoredRange(range)),
    setSorting: (updater: Updater<SortingState>) =>
      useDataTableStore.getState().setTableSorting(tableId, updater),
    setPagination: (updater: Updater<PaginationState>) =>
      useDataTableStore.getState().setTablePagination(tableId, updater),
    setColumnVisibility: (updater: Updater<ColumnVisibilityState>) =>
      useDataTableStore.getState().setTableColumnVisibility(tableId, updater),
    resetAllFilters: () => useDataTableStore.getState().resetTableFilters(tableId),
  };
}
