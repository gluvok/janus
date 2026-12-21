import { create } from "zustand";
import { persist } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";
import type {
  ColumnVisibilityState,
  SortingState,
  PaginationState,
  Updater,
} from "@tanstack/react-table";
import { getDefaultTableState, type TableItemState } from "@/lib/table/strategy";
import { browserStorage } from "../browser-storage";
import { mergePersistedTables } from "./merge-persisted";

function resolveUpdater<T>(updaterOrValue: Updater<T>, previousValue: T): T {
  return typeof updaterOrValue === "function"
    ? (updaterOrValue as (old: T) => T)(previousValue)
    : updaterOrValue;
}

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
  setTableSorting: (tableId: string, updaterOrValue: Updater<SortingState>) => void;
  removeTableSort: (tableId: string, columnId: string) => void;
  resetTableSorting: (tableId: string) => void;
  setTablePagination: (tableId: string, updaterOrValue: Updater<PaginationState>) => void;
  setTableColumnVisibility: (
    tableId: string,
    updaterOrValue: Updater<ColumnVisibilityState>,
  ) => void;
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
    immer((set) => ({
      tables: {},

      setTableSearch: (tableId, search) =>
        set((state) => {
          const table = tableDraft(state, tableId);
          table.search = search;
          table.pagination.pageIndex = 0;
        }),

      setTableFilter: (tableId, key, value, options) =>
        set((state) => {
          const table = tableDraft(state, tableId);
          if (value === "all" || !value) {
            delete table.filters[key];
          } else {
            table.filters[key] = value;
          }
          if (!options?.keepPage) table.pagination.pageIndex = 0;
        }),

      setTableDateRange: (tableId, dateRange) =>
        set((state) => {
          const table = tableDraft(state, tableId);
          table.dateRange = dateRange;
          table.pagination.pageIndex = 0;
        }),

      setTableSorting: (tableId, updaterOrValue) =>
        set((state) => {
          const table = tableDraft(state, tableId);
          table.sorting = resolveUpdater(updaterOrValue, table.sorting);
          table.pagination.pageIndex = 0;
        }),

      removeTableSort: (tableId, columnId) =>
        set((state) => {
          const table = tableDraft(state, tableId);
          table.sorting = table.sorting.filter((s) => s.id !== columnId);
          table.pagination.pageIndex = 0;
        }),

      resetTableSorting: (tableId) =>
        set((state) => {
          const table = tableDraft(state, tableId);
          table.sorting = [];
          table.pagination.pageIndex = 0;
        }),

      setTablePagination: (tableId, updaterOrValue) =>
        set((state) => {
          const table = tableDraft(state, tableId);
          table.pagination = resolveUpdater(updaterOrValue, table.pagination);
        }),

      setTableColumnVisibility: (tableId, updaterOrValue) =>
        set((state) => {
          const table = tableDraft(state, tableId);
          table.columnVisibility = resolveUpdater(updaterOrValue, table.columnVisibility);
        }),

      resetTableFilters: (tableId) =>
        set((state) => {
          const table = tableDraft(state, tableId);
          // The search box has its own clear button, so clearing filters keeps the search.
          table.filters = {};
          table.dateRange = undefined;
          table.pagination.pageIndex = 0;
        }),
    })),
    {
      name: "mesto_tables_state",
      storage: browserStorage(),
      partialize: (state) => ({ tables: state.tables }),
      skipHydration: true,
      merge: mergePersistedTables,
    },
  ),
);
