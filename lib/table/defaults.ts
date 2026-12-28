import type { ColumnVisibilityState, SortingState, PaginationState } from "@tanstack/react-table";

export const PAGE_SIZES = [15, 30, 45, 60] as const;

export interface TableItemState {
  search: string;
  dateRange: { from?: string; to?: string } | undefined;
  sorting: SortingState;
  pagination: PaginationState;
  columnVisibility: ColumnVisibilityState;
  filters: Record<string, string>;
}

const ID_DESC: SortingState = [{ id: "id", desc: true }];
const CREATED_DESC: SortingState = [{ id: "created_at", desc: true }];

const DEFAULT_TABLE_ITEM_STATE: TableItemState = {
  search: "",
  dateRange: undefined,
  sorting: ID_DESC,
  pagination: { pageIndex: 0, pageSize: 15 },
  columnVisibility: {},
  filters: {},
};

function tableDefaults(
  columnVisibility: ColumnVisibilityState,
  sorting: SortingState = CREATED_DESC,
): TableItemState {
  return { ...DEFAULT_TABLE_ITEM_STATE, sorting, columnVisibility };
}

const AUTOMATIC_ENTRY_HIDDEN = { center_id: false, created_at: false, updated_at: false };
const MANUAL_ENTRY_HIDDEN = { ...AUTOMATIC_ENTRY_HIDDEN, creator_id: false };

const AUTOMATIC_WEIGHMENT_HIDDEN = {
  in_entry_id: false,
  out_entry_id: false,
  in_center_id: false,
  out_center_id: false,
  created_at: false,
  updated_at: false,
};
const MANUAL_WEIGHMENT_HIDDEN = {
  ...AUTOMATIC_WEIGHMENT_HIDDEN,
  in_creator_id: false,
  in_creator_username: false,
  in_creator_role: false,
  out_creator_id: false,
  out_creator_username: false,
  out_creator_role: false,
};

// Extra detail for changes: the IDs and role behind the Center and Changed By columns, and the
// new weighment on its own (the Weighment column already shows before -> after).
const CHANGES_HIDDEN = {
  center_id: false,
  actor_id: false,
  actor_role: false,
  new_weighment_id: false,
};

const ID_SORTED_DEFAULTS = tableDefaults({}, ID_DESC);
const CHANGES_DEFAULTS = tableDefaults(CHANGES_HIDDEN, ID_DESC);

const TABLE_DEFAULTS: Record<string, TableItemState> = {
  centers: ID_SORTED_DEFAULTS,
  users: ID_SORTED_DEFAULTS,
  automatic_entries: tableDefaults(AUTOMATIC_ENTRY_HIDDEN),
  manual_entries: tableDefaults(MANUAL_ENTRY_HIDDEN),
  automatic_weighments: tableDefaults(AUTOMATIC_WEIGHMENT_HIDDEN),
  manual_weighments: tableDefaults(MANUAL_WEIGHMENT_HIDDEN),
  automatic_changes: CHANGES_DEFAULTS,
  manual_changes: CHANGES_DEFAULTS,
};

export function getDefaultTableState(tableId: string): TableItemState {
  return TABLE_DEFAULTS[tableId] ?? DEFAULT_TABLE_ITEM_STATE;
}
