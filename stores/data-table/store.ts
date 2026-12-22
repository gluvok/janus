import { create } from "zustand";
import { persist } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";
import {
  functionalUpdate,
  type ColumnVisibilityState,
  type PaginationState,
  type SortingState,
  type Updater,
} from "@tanstack/react-table";
import { ALL_FILTER } from "@/lib/table/filter-helpers";
import { getDefaultTableState, type TableItemState } from "@/lib/table/defaults";
import { browserStorage } from "../browser-storage";
import { mergePersistedTables } from "./merge-persisted";

interface DataTableStoreState {
  tables: Record<string, TableItemState>;

  setTableSearch: (tableId: string, search: string) => void;
  /** `keepPage` is for tidying a saved choice whose rows don't change, e.g. a removed id. */
  setTableFilter: (
    tableId: string,
    key: string,
    value: string,
    options?: { keepPage?: boolean },
  ) => void;
  setTableDateRange: (
    tableId: string,
    dateRange: { from?: string; to?: string } | undefined,
  ) => void;
  setTableSorting: (tableId: string, updater: Updater<SortingState>) => void;
  removeTableSort: (tableId: string, columnId: string) => void;
  resetTableSorting: (tableId: string) => void;
  setTablePagination: (tableId: string, updater: Updater<PaginationState>) => void;
  setTableColumnVisibility: (tableId: string, updater: Updater<ColumnVisibilityState>) => void;
  resetTableFilters: (tableId: string) => void;
}

/**
 * The table's draft, created from its defaults on first use. The defaults are cloned: they are
 * shared module objects, and a plain object put into a draft is not itself a draft.
 */
function tableDraft(state: DataTableStoreState, tableId: string): TableItemState {
  return (state.tables[tableId] ??= structuredClone(getDefaultTableState(tableId)));
}

export const useDataTableStore = create<DataTableStoreState>()(
  persist(
    immer((set) => {
      const update = (tableId: string, recipe: (table: TableItemState) => void) =>
        set((state) => {
          recipe(tableDraft(state, tableId));
        });
      // A change to which rows match, or to their order, starts again from the first page.
      const updateFromFirstPage = (tableId: string, recipe: (table: TableItemState) => void) =>
        update(tableId, (table) => {
          recipe(table);
          table.pagination.pageIndex = 0;
        });

      return {
        tables: {},

        setTableSearch: (tableId, search) =>
          updateFromFirstPage(tableId, (table) => {
            table.search = search;
          }),

        setTableFilter: (tableId, key, value, options) =>
          (options?.keepPage ? update : updateFromFirstPage)(tableId, (table) => {
            if (value === ALL_FILTER || !value) {
              delete table.filters[key];
            } else {
              table.filters[key] = value;
            }
          }),

        setTableDateRange: (tableId, dateRange) =>
          updateFromFirstPage(tableId, (table) => {
            table.dateRange = dateRange;
          }),

        setTableSorting: (tableId, updater) =>
          updateFromFirstPage(tableId, (table) => {
            table.sorting = functionalUpdate(updater, table.sorting);
          }),

        removeTableSort: (tableId, columnId) =>
          updateFromFirstPage(tableId, (table) => {
            table.sorting = table.sorting.filter((s) => s.id !== columnId);
          }),

        resetTableSorting: (tableId) =>
          updateFromFirstPage(tableId, (table) => {
            table.sorting = [];
          }),

        setTablePagination: (tableId, updater) =>
          update(tableId, (table) => {
            table.pagination = functionalUpdate(updater, table.pagination);
          }),

        setTableColumnVisibility: (tableId, updater) =>
          update(tableId, (table) => {
            table.columnVisibility = functionalUpdate(updater, table.columnVisibility);
          }),

        resetTableFilters: (tableId) =>
          updateFromFirstPage(tableId, (table) => {
            // The search box has its own clear button, so clearing filters keeps the search.
            table.filters = {};
            table.dateRange = undefined;
          }),
      };
    }),
    {
      name: "mesto_tables_state",
      storage: browserStorage(),
      partialize: (state) => ({ tables: state.tables }),
      skipHydration: true,
      merge: mergePersistedTables,
    },
  ),
);
