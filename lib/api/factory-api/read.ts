import "server-only";
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { ENTRY_TYPES, type Entry } from "@/lib/schemas/entries";
import { WEIGHMENT_TYPES, type Weighment } from "@/lib/schemas/weighments";
import type { OperationalMode } from "@/lib/rbac";
import { internalError } from "../errors";
import { parseInput } from "../request";
import { endOfDay, isDateOnly } from "../query/date-range";
import type { TableQuery } from "../query/filters";
import {
  emptyPageWithTotal,
  formatPaginatedResponse,
  PAGE_PAST_END,
  pageRange,
  toPagination,
} from "../query/pagination";
import { paramsSchema, singleValuedParams, type ListFilters, type Params } from "./params";
import { toPublicEntry, toPublicWeighment } from "./serialize";

const WEIGHMENT_SELECT_BASE =
  "id, type, vehicle_number, gross, tare, net, in_entry_id, in_time, in_weight, in_center_id, in_center_name, in_images, out_entry_id, out_time, out_weight, out_center_id, out_center_name, out_images, changes, created_at, updated_at";
const ENTRY_SELECT_BASE =
  "id, type, vehicle_number, weight, center_id, center_name, images, weighment, changes, created_at, updated_at";
const paramsSchemaCache = new WeakMap<RecordList<unknown>, ReturnType<typeof paramsSchema>>();

function getParamsSchema(list: RecordList<unknown>) {
  let schema = paramsSchemaCache.get(list);
  if (!schema) {
    schema = paramsSchema(list);
    paramsSchemaCache.set(list, schema);
  }
  return schema;
}

/** One v1 list: the view it reads per mode, the filters it takes and how a row is shown. */
interface RecordList<TRow> extends ListFilters {
  select: Record<OperationalMode, string>;
  toPublic: (row: TRow, mode: OperationalMode) => unknown;
}

export const weighmentsList: RecordList<Weighment> = {
  views: { automatic: "automatic_weighments_view", manual: "manual_weighments_view" },
  select: {
    automatic: WEIGHMENT_SELECT_BASE,
    manual: `${WEIGHMENT_SELECT_BASE}, in_creator_id, in_creator_name, in_creator_username, in_creator_role, in_entry_updated_at, out_creator_id, out_creator_name, out_creator_username, out_creator_role, out_entry_updated_at`,
  },
  idFilters: ["id", "in_center_id", "out_center_id"],
  types: WEIGHMENT_TYPES,
  toPublic: toPublicWeighment,
};

export const entriesList: RecordList<Entry> = {
  views: { automatic: "automatic_entries_view", manual: "manual_entries_view" },
  select: {
    automatic: ENTRY_SELECT_BASE,
    manual: `${ENTRY_SELECT_BASE}, creator_id, creator_name, creator_role`,
  },
  idFilters: ["id", "center_id"],
  types: ENTRY_TYPES,
  toPublic: toPublicEntry,
};

function filteredQuery(
  list: Pick<RecordList<unknown>, "views" | "idFilters" | "types" | "select">,
  mode: OperationalMode,
  params: Params,
  factoryId: number,
  now: string,
  head = false,
): TableQuery {
  let query: TableQuery = supabase
    .from(list.views[mode])
    .select((head ? "*" : list.select[mode]) as "*", { count: "exact", head })
    .eq("factory_id", factoryId);

  if (params.from) {
    // A date-only value is stated in full so no session time zone applies to it.
    query = query.gte(
      "created_at",
      isDateOnly(params.from) ? `${params.from}T00:00:00Z` : params.from,
    );
  }
  // Without `to` the list ends now.
  const to = params.to ?? now;
  query = query.lte("created_at", isDateOnly(to) ? endOfDay(to) : to);

  if (params.vehicle_number) query = query.ilike("vehicle_number", `%${params.vehicle_number}%`);
  if (params.type) query = query.in("type", params.type);
  for (const name of list.idFilters) {
    const ids = params[name] as number[] | undefined;
    if (ids) query = query.in(name, ids);
  }
  return query;
}

/**
 * One page of a factory's weighments or entries in one mode, newest first unless `sort=asc`.
 * The mode comes from the route (/api/v1/weighments/automatic and so on), as in the app's own API.
 */
export async function readRecords<TRow>(
  request: Request,
  factoryId: number,
  list: RecordList<TRow>,
  mode: OperationalMode,
): Promise<NextResponse> {
  const raw = singleValuedParams(new URL(request.url).searchParams);
  const params = parseInput(getParamsSchema(list as RecordList<unknown>), raw) as Params;
  const now = new Date().toISOString();
  const pagination = toPagination(params.page, params.page_size);
  const ascending = params.sort === "asc";

  const { data, count, error } = await filteredQuery(list, mode, params, factoryId, now)
    .order("created_at", { ascending })
    // Rows created at the same moment would otherwise come back in any order across pages.
    .order("id", { ascending })
    .range(...pageRange(pagination));

  if (error?.code === PAGE_PAST_END) {
    return NextResponse.json(
      await emptyPageWithTotal(
        filteredQuery(list, mode, params, factoryId, now, true),
        pagination,
        `[readRecords] ${list.views[mode]} count failed`,
      ),
    );
  }
  if (error) internalError(`[readRecords] ${list.views[mode]} query failed`, error);

  const rows = (data ?? []) as TRow[];
  return NextResponse.json(
    formatPaginatedResponse(
      rows.map((row) => list.toPublic(row, mode)),
      count ?? 0,
      pagination,
    ),
  );
}
