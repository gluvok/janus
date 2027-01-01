import type { ColumnVisibilityState, SortingState, PaginationState } from "@tanstack/react-table";

export const PAGE_SIZES = [15, 30, 45, 60] as const;

export interface TableItemState {
  search: string;
  /** `preset` names the quick range it was picked from, so its dates can move with the calendar. */
  dateRange: { from?: string; to?: string; preset?: string } | undefined;
  sorting: SortingState;
  pagination: PaginationState;
  columnVisibility: ColumnVisibilityState;
  filters: Record<string, string>;
}

const ID_DESC: SortingState = [{ id: "id", desc: true }];
const CREATED_DESC: SortingState = [{ id: "created_at", desc: true }];
// The time a weighment was weighed. Its created_at is when it was paired, which can be later.
const OUT_TIME_DESC: SortingState = [{ id: "out_time", desc: true }];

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

const TABLE_DEFAULTS = {
  centers: ID_SORTED_DEFAULTS,
  users: ID_SORTED_DEFAULTS,
  automatic_entries: tableDefaults(AUTOMATIC_ENTRY_HIDDEN),
  manual_entries: tableDefaults(MANUAL_ENTRY_HIDDEN),
  automatic_weighments: tableDefaults(AUTOMATIC_WEIGHMENT_HIDDEN, OUT_TIME_DESC),
  manual_weighments: tableDefaults(MANUAL_WEIGHMENT_HIDDEN, OUT_TIME_DESC),
  automatic_changes: CHANGES_DEFAULTS,
  manual_changes: CHANGES_DEFAULTS,
} satisfies Record<string, TableItemState>;

export type TableId = keyof typeof TABLE_DEFAULTS;

export function isTableId(id: string): id is TableId {
  return Object.hasOwn(TABLE_DEFAULTS, id);
}

/** Takes any string: what a browser saved can name a table that no longer exists. */
export function getDefaultTableState(tableId: string): TableItemState {
  return isTableId(tableId) ? TABLE_DEFAULTS[tableId] : DEFAULT_TABLE_ITEM_STATE;
}
