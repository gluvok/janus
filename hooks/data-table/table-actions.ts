import type {
  ColumnVisibilityState,
  PaginationState,
  SortingState,
  Updater,
} from "@tanstack/react-table";
import type { DateRange } from "react-day-picker";
import { useDataTableStore } from "@/stores/data-table";

/** Setters for one table's saved state (search, filters, sorting, paging), bound to its id. */
export function tableActions(tableId: string) {
  const store = () => useDataTableStore.getState();
  return {
    setSearch: (val: string) => store().setTableSearch(tableId, val),
    setFilter: (key: string, val: string, options?: { keepPage?: boolean }) =>
      store().setTableFilter(tableId, key, val, options),
    setDateRange: (range: DateRange | undefined) =>
      store().setTableDateRange(
        tableId,
        range ? { from: range.from?.toISOString(), to: range.to?.toISOString() } : undefined,
      ),
    setSorting: (updater: Updater<SortingState>) => store().setTableSorting(tableId, updater),
    removeSort: (columnId: string) => store().removeTableSort(tableId, columnId),
    resetSorting: () => store().resetTableSorting(tableId),
    setPagination: (updater: Updater<PaginationState>) =>
      store().setTablePagination(tableId, updater),
    setColumnVisibility: (updater: Updater<ColumnVisibilityState>) =>
      store().setTableColumnVisibility(tableId, updater),
    setFiltersHidden: (hidden: boolean) => store().setTableFiltersHidden(tableId, hidden),
    resetAllFilters: () => store().resetTableFilters(tableId),
  };
}
