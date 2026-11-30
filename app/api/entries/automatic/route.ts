import {
  executePaginatedEntityQuery,
  applyCommaSeparatedIdFilter,
  applyCommaSeparatedEnumFilter,
} from "@/lib/api-query";
import { handleApiRoute, type ApiContext } from "@/lib/api-handler";
import {
  AUTOMATIC_ENTRY_SELECT_PROJECTION,
  ENTRY_TYPES,
  entryTypeSchema,
  type AutomaticEntry,
} from "@/app/entries/types";

const ALLOWED_SORT_COLUMNS = [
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

export const GET = handleApiRoute(async (request: Request, context: ApiContext) => {
  return executePaginatedEntityQuery<(typeof ALLOWED_SORT_COLUMNS)[number], AutomaticEntry>({
    request,
    factoryId: context.factory.id,
    table: "automatic_entries_view",
    select: AUTOMATIC_ENTRY_SELECT_PROJECTION,
    allowedSortColumns: ALLOWED_SORT_COLUMNS,
    defaultSort: { col: "created_at", ascending: false },
    searchColumns: ["vehicle_number", "center_name"],
    integerColumns: ["id", "weighment_id"],
    numericColumns: ["weight"],
    enumColumns: [{ column: "type", values: ENTRY_TYPES }],
    integerFilterColumns: ["id"],
    applyCustomFilters: (query, params) => {
      let filtered = applyCommaSeparatedIdFilter(
        query,
        params.get("center_id") || params.get("center_ids"),
        "center_id",
      );
      filtered = applyCommaSeparatedEnumFilter(
        filtered,
        params.get("type"),
        "type",
        entryTypeSchema,
      );
      return filtered;
    },
  });
});
