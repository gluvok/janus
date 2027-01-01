import {
  functionalUpdate,
  type ColumnVisibilityState,
  type PaginationState,
  type SortingState,
  type Updater,
} from "@tanstack/react-table";
import type { DateRange } from "react-day-picker";
import { toStoredRange } from "@/lib/table/date-range";
import type { TableId } from "@/lib/table/defaults";
import { ALL_FILTER } from "@/lib/table/filter-helpers";
import { useDataTableStore } from "@/stores/data-table";

/** Setters for one table's saved state (search, filters, sorting, paging), bound to its id. */
export function tableActions(tableId: TableId) {
  const { updateTable } = useDataTableStore.getState();
  return {
    setSearch: (search: string) =>
      updateTable(tableId, (table) => {
        table.search = search;
      }),
    /** `keepPage` is for tidying a saved choice whose rows don't change, e.g. a removed id. */
    setFilter: (key: string, value: string, options?: { keepPage?: boolean }) =>
      updateTable(
        tableId,
        (table) => {
          if (value === ALL_FILTER || !value) {
            delete table.filters[key];
          } else {
            table.filters[key] = value;
          }
        },
        options,
      ),
    /** `preset` names the quick range that was picked, if one was. */
    setDateRange: (range: DateRange | undefined, preset?: string) =>
      updateTable(tableId, (table) => {
        table.dateRange = toStoredRange(range, preset);
      }),
    setSorting: (updater: Updater<SortingState>) =>
      updateTable(tableId, (table) => {
        table.sorting = functionalUpdate(updater, table.sorting);
      }),
    setPagination: (updater: Updater<PaginationState>) =>
      updateTable(
        tableId,
        (table) => {
          table.pagination = functionalUpdate(updater, table.pagination);
        },
        { keepPage: true },
      ),
    setColumnVisibility: (updater: Updater<ColumnVisibilityState>) =>
      updateTable(
        tableId,
        (table) => {
          table.columnVisibility = functionalUpdate(updater, table.columnVisibility);
        },
        { keepPage: true },
      ),
    /** The search box has its own clear button, so clearing filters keeps the search. */
    resetAllFilters: () =>
      updateTable(tableId, (table) => {
        table.filters = {};
        table.dateRange = undefined;
      }),
  };
}
