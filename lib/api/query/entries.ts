import "server-only";
import type { NextResponse } from "next/server";
import { executePaginatedEntityQuery } from "./entity-query";
import {
  applyCommaSeparatedIdFilter,
  applyCommaSeparatedEnumFilter,
  type TableQuery,
} from "./filters";
import {
  ENTRY_TYPES,
  entryTypeSchema,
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

function applyCommonEntryFilters(query: TableQuery, searchParams: URLSearchParams): TableQuery {
  const filtered = applyCommaSeparatedIdFilter(
    query,
    searchParams.get("center_id") || searchParams.get("center_ids"),
    "center_id",
  );
  return applyCommaSeparatedEnumFilter(filtered, searchParams.get("type"), "type", entryTypeSchema);
}

function applyManualEntryFilters(query: TableQuery, searchParams: URLSearchParams): TableQuery {
  return applyCommaSeparatedIdFilter(
    applyCommonEntryFilters(query, searchParams),
    searchParams.get("creator_id") || searchParams.get("creator_ids"),
    "creator_id",
  );
}

export async function executeAutomaticEntriesQuery(
  request: Request,
  factoryId: number,
): Promise<NextResponse> {
  return executePaginatedEntityQuery<AutomaticEntrySortColumn, AutomaticEntry>({
    request,
    factoryId,
    table: "automatic_entries_view",
    select: AUTOMATIC_ENTRY_SELECT_PROJECTION,
    allowedSortColumns: ALLOWED_AUTOMATIC_ENTRY_SORT_COLUMNS,
    defaultSort: { col: "created_at", ascending: false },
    searchColumns: ["vehicle_number"],
    relationSearch: [{ idColumn: "center_id", source: "centers" }],
    integerColumns: ["id", "weighment_id"],
    numericColumns: ["weight"],
    enumColumns: [{ column: "type", values: ENTRY_TYPES }],
    integerFilterColumns: ["id"],
    applyCustomFilters: applyCommonEntryFilters,
  });
}

export async function executeManualEntriesQuery(
  request: Request,
  factoryId: number,
): Promise<NextResponse> {
  return executePaginatedEntityQuery<ManualEntrySortColumn, ManualEntry>({
    request,
    factoryId,
    table: "manual_entries_view",
    select: MANUAL_ENTRY_SELECT_PROJECTION,
    allowedSortColumns: ALLOWED_MANUAL_ENTRY_SORT_COLUMNS,
    defaultSort: { col: "created_at", ascending: false },
    searchColumns: ["vehicle_number"],
    relationSearch: [
      { idColumn: "center_id", source: "centers" },
      { idColumn: "creator_id", source: "users" },
    ],
    integerColumns: ["id", "weighment_id"],
    numericColumns: ["weight"],
    enumColumns: [
      { column: "type", values: ENTRY_TYPES },
      { column: "creator_role", values: USER_ROLES },
    ],
    integerFilterColumns: ["id"],
    applyCustomFilters: applyManualEntryFilters,
  });
}
