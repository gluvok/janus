import "server-only";
import type { NextResponse } from "next/server";
import { executePaginatedEntityQuery } from "./entity-query";
import {
  WEIGHMENT_TYPES,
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

const AUTOMATIC_WEIGHMENT_QUERY = {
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
  integerFilterColumns: ["id", "in_center_id", "out_center_id"],
  enumFilterColumns: [{ column: "type", values: WEIGHMENT_TYPES }],
} as const;

/** The automatic read plus who typed each side in. */
const MANUAL_WEIGHMENT_QUERY = {
  ...AUTOMATIC_WEIGHMENT_QUERY,
  table: "manual_weighments_view",
  select: MANUAL_WEIGHMENT_SELECT_PROJECTION,
  allowedSortColumns: ALLOWED_MANUAL_WEIGHMENT_SORT_COLUMNS,
  relationSearch: [
    ...AUTOMATIC_WEIGHMENT_QUERY.relationSearch,
    { idColumn: "in_creator_id", source: "users" },
    { idColumn: "out_creator_id", source: "users" },
  ],
  enumColumns: [
    ...AUTOMATIC_WEIGHMENT_QUERY.enumColumns,
    { column: "in_creator_role", values: USER_ROLES },
    { column: "out_creator_role", values: USER_ROLES },
  ],
  integerFilterColumns: [
    ...AUTOMATIC_WEIGHMENT_QUERY.integerFilterColumns,
    "in_creator_id",
    "out_creator_id",
  ],
} as const;

export function executeAutomaticWeighmentsQuery(
  request: Request,
  factoryId: number,
): Promise<NextResponse> {
  return executePaginatedEntityQuery<AutomaticWeighmentSortColumn, AutomaticWeighment>({
    request,
    factoryId,
    ...AUTOMATIC_WEIGHMENT_QUERY,
  });
}

export function executeManualWeighmentsQuery(
  request: Request,
  factoryId: number,
): Promise<NextResponse> {
  return executePaginatedEntityQuery<ManualWeighmentSortColumn, ManualWeighment>({
    request,
    factoryId,
    ...MANUAL_WEIGHMENT_QUERY,
  });
}
