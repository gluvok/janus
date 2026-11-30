import type { ColumnVisibilityState, SortingState, PaginationState } from "@tanstack/react-table";

export const DEFAULT_PAGE_SIZE = 15;

export interface BaseTableState {
  search: string;
  dateRange: { from?: string; to?: string } | undefined;
  sorting: SortingState;
  pagination: PaginationState;
  columnVisibility: ColumnVisibilityState;
  filters: Record<string, string>;
}

// Unified Table State bag for generic consumer compatibility
export type TableItemState = BaseTableState;

export const DEFAULT_TABLE_ITEM_STATE: TableItemState = {
  search: "",
  dateRange: undefined,
  sorting: [{ id: "id", desc: true }],
  pagination: { pageIndex: 0, pageSize: DEFAULT_PAGE_SIZE },
  columnVisibility: {},
  filters: {},
};

export interface TableStrategy<TState = BaseTableState> {
  defaultState: TState;
}

function createTableStrategy(
  defaultColumnVisibility: ColumnVisibilityState = {},
  defaultSorting: SortingState = [{ id: "created_at", desc: true }],
): TableStrategy<BaseTableState> {
  return {
    defaultState: {
      ...DEFAULT_TABLE_ITEM_STATE,
      sorting: defaultSorting,
      columnVisibility: defaultColumnVisibility,
    },
  };
}

export const centersStrategy = createTableStrategy({}, [{ id: "id", desc: true }]);

export const usersStrategy = createTableStrategy({}, [{ id: "id", desc: true }]);

export const automaticEntriesStrategy = createTableStrategy({
  center_id: false,
  created_at: false,
  updated_at: false,
});

export const manualEntriesStrategy = createTableStrategy({
  center_id: false,
  creator_id: false,
  created_at: false,
  updated_at: false,
});

export const automaticWeighmentsStrategy = createTableStrategy({
  in_entry_id: false,
  out_entry_id: false,
  in_center_id: false,
  out_center_id: false,
  created_at: false,
  updated_at: false,
});

export const manualWeighmentsStrategy = createTableStrategy({
  in_entry_id: false,
  out_entry_id: false,
  in_center_id: false,
  out_center_id: false,
  in_creator_id: false,
  in_creator_username: false,
  in_creator_role: false,
  out_creator_id: false,
  out_creator_username: false,
  out_creator_role: false,
  created_at: false,
  updated_at: false,
});

/* -------------------------------------------------------------------------- */
/* Declarative Table Registry                                                 */
/* -------------------------------------------------------------------------- */

export const TABLE_STRATEGIES = {
  centers: centersStrategy,
  users: usersStrategy,
  automatic_entries: automaticEntriesStrategy,
  manual_entries: manualEntriesStrategy,
  automatic_weighments: automaticWeighmentsStrategy,
  manual_weighments: manualWeighmentsStrategy,
} as const;

export type TableId = keyof typeof TABLE_STRATEGIES;
