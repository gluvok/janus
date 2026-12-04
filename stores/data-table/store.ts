import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ColumnVisibilityState, Updater } from "@tanstack/react-table";
import { getDefaultTableState } from "@/lib/table/strategy";
import { browserStorage } from "../browser-storage";
import { mergePersistedTables, type TableViewPrefs } from "./merge-persisted";

function resolveUpdater<T>(updaterOrValue: Updater<T>, previousValue: T): T {
  return typeof updaterOrValue === "function"
    ? (updaterOrValue as (old: T) => T)(previousValue)
    : updaterOrValue;
}

/**
 * Per-browser view preferences for each table. The query itself (search, filters, sorting,
 * page) lives in the page URL; see lib/table/url-state.ts.
 */
interface DataTableStoreState {
  tables: Record<string, TableViewPrefs>;

  setTableColumnVisibility: (
    tableId: string,
    updaterOrValue: Updater<ColumnVisibilityState>,
  ) => void;
  setTableFiltersHidden: (tableId: string, filtersHidden: boolean) => void;
}

export function getDefaultViewPrefs(tableId: string): TableViewPrefs {
  const { columnVisibility, filtersHidden } = getDefaultTableState(tableId);
  return { columnVisibility, filtersHidden };
}

function updateTablePrefs(
  state: DataTableStoreState,
  tableId: string,
  updater: (prev: TableViewPrefs) => Partial<TableViewPrefs>,
): { tables: Record<string, TableViewPrefs> } {
  const prev = state.tables[tableId] ?? getDefaultViewPrefs(tableId);
  return { tables: { ...state.tables, [tableId]: { ...prev, ...updater(prev) } } };
}

export const useDataTableStore = create<DataTableStoreState>()(
  persist(
    (set) => ({
      tables: {},

      setTableColumnVisibility: (tableId, updaterOrValue) =>
        set((state) =>
          updateTablePrefs(state, tableId, (prev) => ({
            columnVisibility: resolveUpdater(updaterOrValue, prev.columnVisibility),
          })),
        ),

      setTableFiltersHidden: (tableId, filtersHidden) =>
        set((state) => updateTablePrefs(state, tableId, () => ({ filtersHidden }))),
    }),
    {
      name: "mesto_tables_state",
      // localStorage hydrates synchronously when the store is created in the browser. Readers
      // render inside <BrowserOnly>, so the server's defaults never reach the page.
      storage: browserStorage(),
      partialize: (state) => ({ tables: state.tables }),
      merge: mergePersistedTables,
    },
  ),
);
