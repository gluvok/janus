import type { NextResponse } from "next/server";
import { executePaginatedEntityQuery, applyCommaSeparatedEnumFilter } from "@/lib/api-query";
import {
  CHANGELOG_ACTIONS,
  CHANGELOG_ENTRY_TYPES,
  CHANGELOG_SELECT_PROJECTION,
  changelogActionSchema,
  changelogEntryTypeSchema,
  type Changelog,
} from "@/app/changelog/types";
import { USER_ROLES } from "@/app/users/types";
import type { EntityMode } from "@/stores/use-mode-store";

const ALLOWED_SORT_COLUMNS = [
  "id",
  "entry_id",
  "weighment_id",
  "action",
  "entry_type",
  "vehicle_number",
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
  mode: EntityMode,
): Promise<NextResponse> {
  return executePaginatedEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], Changelog>({
    request,
    factoryId,
    table: `${mode}_changelogs_view`,
    select: CHANGELOG_SELECT_PROJECTION,
    allowedSortColumns: ALLOWED_SORT_COLUMNS,
    defaultSort: { col: "created_at", ascending: false },
    searchColumns: [
      "vehicle_number",
      "old_vehicle_number",
      "new_vehicle_number",
      "reason",
      "center_name",
      "actor_name",
      "actor_username",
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
