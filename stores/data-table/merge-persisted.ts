import type { ColumnVisibilityState } from "@tanstack/react-table";
import { getDefaultTableState } from "@/lib/table/strategy";

export interface TableViewPrefs {
  columnVisibility: ColumnVisibilityState;
  filtersHidden: boolean;
}

/**
 * Restores saved view preferences over the defaults, so a column added since they were saved
 * keeps its default. Older saves also held the query (search, filters, page); that now lives in
 * the URL, so only the preferences are read back.
 */
export function mergePersistedTables<S extends { tables: Record<string, TableViewPrefs> }>(
  persistedState: unknown,
  currentState: S,
): S {
  const persisted = persistedState as
    | { tables?: Record<string, Partial<TableViewPrefs>> }
    | undefined;
  if (!persisted?.tables || typeof persisted.tables !== "object") {
    return currentState;
  }
  const mergedTables: Record<string, TableViewPrefs> = {};
  for (const [tableId, saved] of Object.entries(persisted.tables)) {
    if (!saved) continue;
    const defaults = getDefaultTableState(tableId);
    mergedTables[tableId] = {
      columnVisibility: { ...defaults.columnVisibility, ...saved.columnVisibility },
      filtersHidden: saved.filtersHidden ?? defaults.filtersHidden,
    };
  }
  return { ...currentState, tables: mergedTables };
}
