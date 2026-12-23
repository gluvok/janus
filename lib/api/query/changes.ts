import "server-only";
import type { NextResponse } from "next/server";
import { executePaginatedEntityQuery } from "./entity-query";
import {
  CHANGE_ACTIONS,
  CHANGE_ENTRY_TYPES,
  CHANGE_SELECT_PROJECTION,
  type Changes,
} from "@/lib/schemas/changes";
import { USER_ROLES } from "@/lib/schemas/users";
import type { OperationalMode } from "@/lib/rbac";

const ALLOWED_SORT_COLUMNS = [
  "id",
  "entry_id",
  "weighment_id",
  "new_weighment_id",
  "action",
  "entry_type",
  "old_vehicle_number",
  "new_vehicle_number",
  "reason",
  "center_id",
  "center_name",
  "actor_id",
  "actor_name",
  "actor_username",
  "actor_role",
  "created_at",
] as const;

export function executeChangesQuery(
  request: Request,
  factoryId: number,
  mode: OperationalMode,
): Promise<NextResponse> {
  return executePaginatedEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], Changes>({
    request,
    factoryId,
    table: `${mode}_changes_view`,
    select: CHANGE_SELECT_PROJECTION,
    allowedSortColumns: ALLOWED_SORT_COLUMNS,
    defaultSort: { col: "created_at", ascending: false },
    searchColumns: ["old_vehicle_number", "new_vehicle_number", "vehicle_number", "reason"],
    plateColumns: ["old_vehicle_number", "vehicle_number"],
    relationSearch: [
      { idColumn: "center_id", source: "centers" },
      { idColumn: "actor_id", source: "users" },
    ],
    integerColumns: ["id", "entry_id", "weighment_id", "new_weighment_id"],
    enumColumns: [
      { column: "action", values: CHANGE_ACTIONS },
      { column: "entry_type", values: CHANGE_ENTRY_TYPES },
      { column: "actor_role", values: USER_ROLES },
    ],
    integerFilterColumns: [
      "id",
      "entry_id",
      "weighment_id",
      "new_weighment_id",
      "center_id",
      "actor_id",
    ],
    enumFilterColumns: [
      { column: "action", values: CHANGE_ACTIONS },
      { column: "entry_type", values: CHANGE_ENTRY_TYPES },
    ],
  });
}
