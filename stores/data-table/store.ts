import { create } from "zustand";
import { persist } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";
import { getDefaultTableState, type TableId, type TableItemState } from "@/lib/table/defaults";
import { browserStorage } from "../browser-storage";
import {
  mergePersistedTables,
  migratePersistedTables,
  type PersistedTablesPayload,
} from "./merge-persisted";

interface DataTableStoreState {
  tables: Record<string, TableItemState>;
  /**
   * Changes one table's draft; `tableActions` names the changes. A change to which rows match, or
   * to their order, starts again from the first page, so only other changes pass `keepPage`.
   */
  updateTable: (
    tableId: TableId,
    recipe: (table: TableItemState) => void,
    options?: { keepPage?: boolean },
  ) => void;
}

export const useDataTableStore = create<DataTableStoreState>()(
  persist(
    immer((set) => ({
      tables: {},
      updateTable: (tableId, recipe, options) =>
        set((state) => {
          // Created from the defaults on first use, and cloned: they are shared module objects, and
          // a plain object put into a draft is not itself a draft.
          const table = (state.tables[tableId] ??= structuredClone(getDefaultTableState(tableId)));
          recipe(table);
          if (!options?.keepPage) table.pagination.pageIndex = 0;
        }),
    })),
    {
      name: "mesto_tables_state",
      version: 2,
      storage: browserStorage<PersistedTablesPayload>("localStorage", { skipUnchanged: true }),
      partialize: (state): PersistedTablesPayload => ({
        tables: Object.fromEntries(
          (Object.entries(state.tables) as [string, TableItemState][]).map(([id, t]) => [
            id,
            {
              dateRange: t.dateRange,
              sorting: t.sorting,
              pagination: { pageSize: t.pagination.pageSize },
              columnVisibility: t.columnVisibility,
              filters: t.filters,
            },
          ]),
        ),
      }),
      migrate: migratePersistedTables,
      skipHydration: true,
      merge: mergePersistedTables,
    },
  ),
);
