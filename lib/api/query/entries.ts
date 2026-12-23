import "server-only";
import type { NextResponse } from "next/server";
import { executePaginatedEntityQuery } from "./entity-query";
import {
  ENTRY_TYPES,
  AUTOMATIC_ENTRY_SELECT_PROJECTION,
  MANUAL_ENTRY_SELECT_PROJECTION,
  type AutomaticEntry,
  type ManualEntry,
} from "@/lib/schemas/entries";
import { USER_ROLES } from "@/lib/schemas/users";

const ALLOWED_AUTOMATIC_ENTRY_SORT_COLUMNS = [
  "id",
  "vehicle_number",
  "weight",
  "type",
  "weighment_id",
  "center_id",
  "center_name",
  "created_at",
  "updated_at",
] as const;

type AutomaticEntrySortColumn = (typeof ALLOWED_AUTOMATIC_ENTRY_SORT_COLUMNS)[number];

const ALLOWED_MANUAL_ENTRY_SORT_COLUMNS = [
  ...ALLOWED_AUTOMATIC_ENTRY_SORT_COLUMNS,
  "creator_id",
  "creator_name",
  "creator_username",
  "creator_role",
] as const;

type ManualEntrySortColumn = (typeof ALLOWED_MANUAL_ENTRY_SORT_COLUMNS)[number];

const AUTOMATIC_ENTRY_QUERY = {
  table: "automatic_entries_view",
  select: AUTOMATIC_ENTRY_SELECT_PROJECTION,
  allowedSortColumns: ALLOWED_AUTOMATIC_ENTRY_SORT_COLUMNS,
  defaultSort: { col: "created_at", ascending: false },
  searchColumns: ["vehicle_number"],
  plateColumns: ["vehicle_number"],
  relationSearch: [{ idColumn: "center_id", source: "centers" }],
  integerColumns: ["id", "weighment_id"],
  numericColumns: ["weight"],
  enumColumns: [{ column: "type", values: ENTRY_TYPES }],
  integerFilterColumns: ["id", "center_id"],
  enumFilterColumns: [{ column: "type", values: ENTRY_TYPES }],
} as const;

/** The automatic read plus who typed each entry in. */
const MANUAL_ENTRY_QUERY = {
  ...AUTOMATIC_ENTRY_QUERY,
  table: "manual_entries_view",
  select: MANUAL_ENTRY_SELECT_PROJECTION,
  allowedSortColumns: ALLOWED_MANUAL_ENTRY_SORT_COLUMNS,
  relationSearch: [
    ...AUTOMATIC_ENTRY_QUERY.relationSearch,
    { idColumn: "creator_id", source: "users" },
  ],
  enumColumns: [
    ...AUTOMATIC_ENTRY_QUERY.enumColumns,
    { column: "creator_role", values: USER_ROLES },
  ],
  integerFilterColumns: [...AUTOMATIC_ENTRY_QUERY.integerFilterColumns, "creator_id"],
} as const;

export function executeAutomaticEntriesQuery(
  request: Request,
  factoryId: number,
): Promise<NextResponse> {
  return executePaginatedEntityQuery<AutomaticEntrySortColumn, AutomaticEntry>({
    request,
    factoryId,
    ...AUTOMATIC_ENTRY_QUERY,
  });
}

export function executeManualEntriesQuery(
  request: Request,
  factoryId: number,
): Promise<NextResponse> {
  return executePaginatedEntityQuery<ManualEntrySortColumn, ManualEntry>({
    request,
    factoryId,
    ...MANUAL_ENTRY_QUERY,
  });
}
