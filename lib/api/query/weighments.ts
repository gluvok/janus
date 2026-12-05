import "server-only";
import { NextResponse } from "next/server";
import { executePaginatedEntityQuery } from "./entity-query";
import {
  parseIdFilter,
  applyCommaSeparatedIdFilter,
  applyCommaSeparatedEnumFilter,
  type TableQuery,
} from "./filters";
import {
  WEIGHMENT_TYPES,
  weighmentTypeSchema,
  AUTOMATIC_WEIGHMENT_SELECT_PROJECTION,
  MANUAL_WEIGHMENT_SELECT_PROJECTION,
  type AutomaticWeighment,
  type ManualWeighment,
} from "@/lib/schemas/weighments";
import { USER_ROLES } from "@/lib/schemas/users";

const ALLOWED_AUTOMATIC_WEIGHMENT_SORT_COLUMNS = [
  "id",
  "vehicle_number",
  "gross",
  "tare",
  "net",
  "type",
  "in_entry_id",
  "out_entry_id",
  "in_center_id",
  "in_center_name",
  "out_center_id",
  "out_center_name",
  "in_time",
  "out_time",
  "created_at",
  "updated_at",
] as const;

type AutomaticWeighmentSortColumn = (typeof ALLOWED_AUTOMATIC_WEIGHMENT_SORT_COLUMNS)[number];

const ALLOWED_MANUAL_WEIGHMENT_SORT_COLUMNS = [
  ...ALLOWED_AUTOMATIC_WEIGHMENT_SORT_COLUMNS,
  "in_creator_id",
  "in_creator_name",
  "in_creator_username",
  "in_creator_role",
  "out_creator_id",
  "out_creator_name",
  "out_creator_username",
  "out_creator_role",
] as const;

type ManualWeighmentSortColumn = (typeof ALLOWED_MANUAL_WEIGHMENT_SORT_COLUMNS)[number];

function applyCommonWeighmentFilters(query: TableQuery, searchParams: URLSearchParams): TableQuery {
  let filtered = query;
  for (const column of ["id", "in_center_id", "out_center_id"]) {
    filtered = applyCommaSeparatedIdFilter(filtered, searchParams.get(column), column);
  }

  // `center_ids` matches a weighment whose in or out reading was at any of the centers.
  const centerIds = parseIdFilter(searchParams.get("center_ids") || searchParams.get("center_id"));
  if (centerIds !== null) {
    const idList = `(${centerIds.join(",")})`;
    filtered = filtered.or(`in_center_id.in.${idList},out_center_id.in.${idList}`);
  }

  return applyCommaSeparatedEnumFilter(
    filtered,
    searchParams.get("type"),
    "type",
    weighmentTypeSchema,
  );
}

function applyManualWeighmentFilters(query: TableQuery, searchParams: URLSearchParams): TableQuery {
  let filtered = applyCommonWeighmentFilters(query, searchParams);
  for (const column of ["in_creator_id", "out_creator_id"]) {
    filtered = applyCommaSeparatedIdFilter(filtered, searchParams.get(column), column);
  }
  return filtered;
}

export async function executeAutomaticWeighmentsQuery(
  request: Request,
  factoryId: number,
): Promise<NextResponse> {
  return executePaginatedEntityQuery<AutomaticWeighmentSortColumn, AutomaticWeighment>({
    request,
    factoryId,
    table: "automatic_weighments_view",
    select: AUTOMATIC_WEIGHMENT_SELECT_PROJECTION,
    allowedSortColumns: ALLOWED_AUTOMATIC_WEIGHMENT_SORT_COLUMNS,
    defaultSort: { col: "created_at", ascending: false },
    searchColumns: ["vehicle_number"],
    relationSearch: [
      { idColumn: "in_center_id", source: "centers" },
      { idColumn: "out_center_id", source: "centers" },
    ],
    integerColumns: ["id"],
    numericColumns: ["net", "gross", "tare"],
    enumColumns: [{ column: "type", values: WEIGHMENT_TYPES }],
    applyCustomFilters: applyCommonWeighmentFilters,
  });
}

export async function executeManualWeighmentsQuery(
  request: Request,
  factoryId: number,
): Promise<NextResponse> {
  return executePaginatedEntityQuery<ManualWeighmentSortColumn, ManualWeighment>({
    request,
    factoryId,
    table: "manual_weighments_view",
    select: MANUAL_WEIGHMENT_SELECT_PROJECTION,
    allowedSortColumns: ALLOWED_MANUAL_WEIGHMENT_SORT_COLUMNS,
    defaultSort: { col: "created_at", ascending: false },
    searchColumns: ["vehicle_number"],
    relationSearch: [
      { idColumn: "in_center_id", source: "centers" },
      { idColumn: "out_center_id", source: "centers" },
      { idColumn: "in_creator_id", source: "users" },
      { idColumn: "out_creator_id", source: "users" },
    ],
    integerColumns: ["id"],
    numericColumns: ["net", "gross", "tare"],
    enumColumns: [
      { column: "type", values: WEIGHMENT_TYPES },
      { column: "in_creator_role", values: USER_ROLES },
      { column: "out_creator_role", values: USER_ROLES },
    ],
    applyCustomFilters: applyManualWeighmentFilters,
  });
}
