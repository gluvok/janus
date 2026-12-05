import "server-only";
import type { NextResponse } from "next/server";
import { executePaginatedEntityQuery } from "./entity-query";
import { applyCommaSeparatedEnumFilter } from "./filters";
import {
  CHANGELOG_ACTIONS,
  CHANGELOG_ENTRY_TYPES,
  CHANGELOG_SELECT_PROJECTION,
  changelogActionSchema,
  changelogEntryTypeSchema,
  type Changelog,
} from "@/lib/schemas/changelog";
import { USER_ROLES } from "@/lib/schemas/users";
import type { OperationalMode } from "@/lib/rbac";

const ALLOWED_SORT_COLUMNS = [
  "id",
  "entry_id",
  "weighment_id",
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

export function executeChangelogsQuery(
  request: Request,
  factoryId: number,
  mode: OperationalMode,
): Promise<NextResponse> {
  return executePaginatedEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], Changelog>({
    request,
    factoryId,
    table: `${mode}_changelogs_view`,
    select: CHANGELOG_SELECT_PROJECTION,
    allowedSortColumns: ALLOWED_SORT_COLUMNS,
    defaultSort: { col: "created_at", ascending: false },
    searchColumns: [
      "old_vehicle_number",
      "new_vehicle_number",
      "vehicle_number",
      "reason",
    ],
    relationSearch: [
      { idColumn: "center_id", source: "centers" },
      { idColumn: "actor_id", source: "users" },
    ],
    integerColumns: ["id", "entry_id", "weighment_id"],
    enumColumns: [
      { column: "action", values: CHANGELOG_ACTIONS },
      { column: "entry_type", values: CHANGELOG_ENTRY_TYPES },
      { column: "actor_role", values: USER_ROLES },
    ],
    integerFilterColumns: ["id", "entry_id", "weighment_id", "center_id", "actor_id"],
    applyCustomFilters: (query, params) => {
      const filtered = applyCommaSeparatedEnumFilter(
        query,
        params.get("action"),
        "action",
        changelogActionSchema,
      );
      return applyCommaSeparatedEnumFilter(
        filtered,
        params.get("entry_type"),
        "entry_type",
        changelogEntryTypeSchema,
      );
    },
  });
}
