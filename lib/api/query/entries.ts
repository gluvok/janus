import "server-only";
import type { NextResponse } from "next/server";
import { executeEntityQuery } from "./entity-query";
import {
  ENTRY_TYPES,
  AUTOMATIC_ENTRY_SELECT_PROJECTION,
  MANUAL_ENTRY_SELECT_PROJECTION,
} from "@/lib/schemas/entries";
import { USER_ROLES } from "@/lib/schemas/users";
import type { OperationalMode } from "@/lib/rbac";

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

const ALLOWED_MANUAL_ENTRY_SORT_COLUMNS = [
  ...ALLOWED_AUTOMATIC_ENTRY_SORT_COLUMNS,
  "creator_id",
  "creator_name",
  "creator_username",
  "creator_role",
] as const;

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

const ENTRY_QUERIES = {
  automatic: AUTOMATIC_ENTRY_QUERY,
  manual: MANUAL_ENTRY_QUERY,
} satisfies Record<OperationalMode, unknown>;

export function executeEntriesQuery(
  request: Request,
  factoryId: number,
  mode: OperationalMode,
): Promise<NextResponse> {
  return executeEntityQuery({ request, factoryId, ...ENTRY_QUERIES[mode] });
}
