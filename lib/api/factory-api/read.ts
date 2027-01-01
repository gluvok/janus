import "server-only";
import { NextResponse } from "next/server";
import type * as z from "zod";
import { supabase } from "@/lib/supabase";
import type { Entry } from "@/lib/schemas/entries";
import type { Weighment } from "@/lib/schemas/weighments";
import type { OperationalMode } from "@/lib/rbac";
import { internalError } from "../errors";
import { parseInput, singleValuedParams } from "../request";
import { endOfDay, isDateOnly } from "../query/date-range";
import type { TableQuery } from "../query/filters";
import {
  emptyPageWithTotal,
  formatPaginatedResponse,
  PAGE_PAST_END,
  pageRange,
  toPagination,
} from "../query/pagination";
import { entryParams, ID_FILTERS, weighmentParams, type Params } from "./params";
import { toPublicEntry, toPublicWeighment } from "./serialize";

const WEIGHMENT_SELECT_BASE =
  "id, type, vehicle_number, gross, tare, net, in_entry_id, in_time, in_weight, in_center_id, in_center_name, in_images, out_entry_id, out_time, out_weight, out_center_id, out_center_name, out_images, changes, created_at, updated_at";
const ENTRY_SELECT_BASE =
  "id, type, vehicle_number, weight, center_id, center_name, images, weighment, changes, created_at, updated_at";

/** One v1 list: the view it reads per mode, the filters it takes and how a row is shown. */
interface RecordList<TRow> {
  views: Record<OperationalMode, `${OperationalMode}_${"entries" | "weighments"}_view`>;
  select: Record<OperationalMode, string>;
  params: z.ZodType<Params>;
  toPublic: (row: TRow, mode: OperationalMode) => unknown;
}

export const weighmentsList: RecordList<Weighment> = {
  views: { automatic: "automatic_weighments_view", manual: "manual_weighments_view" },
  select: {
    automatic: WEIGHMENT_SELECT_BASE,
    manual: `${WEIGHMENT_SELECT_BASE}, in_creator_id, in_creator_name, in_creator_username, in_creator_role, in_entry_updated_at, out_creator_id, out_creator_name, out_creator_username, out_creator_role, out_entry_updated_at`,
  },
  params: weighmentParams,
  toPublic: toPublicWeighment,
};

export const entriesList: RecordList<Entry> = {
  views: { automatic: "automatic_entries_view", manual: "manual_entries_view" },
  select: {
    automatic: ENTRY_SELECT_BASE,
    manual: `${ENTRY_SELECT_BASE}, creator_id, creator_name, creator_role`,
  },
  params: entryParams,
  toPublic: toPublicEntry,
};

// A date-only value is stated in full so no session time zone applies to it.
const startOf = (time: string) => (isDateOnly(time) ? `${time}T00:00:00Z` : time);

/** The ids and change times of the records `params` asks for, or with `head` only their number. */
function filteredQuery(
  view: string,
  params: Params,
  factoryId: number,
  now: string,
  head = false,
): TableQuery {
  let query: TableQuery = supabase
    .from(view)
    .select((head ? "*" : "id, updated_at") as "*", { count: "exact", head })
    .eq("factory_id", factoryId);

  if (params.updated_from) query = query.gte("updated_at", startOf(params.updated_from));
  if (params.from) query = query.gte("created_at", startOf(params.from));
  // Without `to` the list ends now, so new records don't push others onto the next page. Changes
  // since updated_from need no end: read oldest first, new ones come last.
  const to = params.to ?? (params.updated_from ? undefined : now);
  if (to) query = query.lte("created_at", isDateOnly(to) ? endOfDay(to) : to);

  if (params.vehicle_number) query = query.ilike("vehicle_number", `%${params.vehicle_number}%`);
  if (params.type) query = query.in("type", params.type);
  for (const name of ID_FILTERS) {
    const ids = params[name];
    if (ids) query = query.in(name, ids);
  }
  return query;
}

/**
 * One page of a factory's weighments or entries in one mode, newest first unless `sort=asc`.
 * The mode comes from the route (/api/v1/weighments/automatic and so on), as in the app's own API.
 */
export async function readRecords<TRow extends { id: number; updated_at: string }>(
  request: Request,
  factoryId: number,
  list: RecordList<TRow>,
  mode: OperationalMode,
): Promise<NextResponse> {
  const params = parseInput(list.params, singleValuedParams(new URL(request.url).searchParams));
  const now = new Date().toISOString();
  const pagination = toPagination(params.page, params.page_size);
  const ascending = params.sort === "asc";
  const view = list.views[mode];

  const page = await filteredQuery(view, params, factoryId, now)
    .order(params.updated_from ? "updated_at" : "created_at", { ascending })
    // Rows of the same moment would otherwise come back in any order across pages.
    .order("id", { ascending })
    .range(...pageRange(pagination));

  if (page.error?.code === PAGE_PAST_END) {
    return NextResponse.json(
      await emptyPageWithTotal(
        filteredQuery(view, params, factoryId, now, true),
        pagination,
        `[readRecords] ${view} count failed`,
      ),
    );
  }
  if (page.error) internalError(`[readRecords] ${view} query failed`, page.error);

  // Read by id: with an offset, Postgres would build the photos, weighment and changes of every
  // skipped row too.
  const found = page.data as Pick<TRow, "id" | "updated_at">[];
  const { data, error } = await supabase
    .from(view)
    .select(list.select[mode] as "*")
    .eq("factory_id", factoryId)
    .in(
      "id",
      found.map((row) => row.id),
    );
  if (error) internalError(`[readRecords] ${view} rows query failed`, error);

  const rows = new Map((data as TRow[]).map((row) => [row.id, row]));
  const records = found.flatMap(({ id, updated_at }) => {
    const row = rows.get(id);
    // A record changed since the first read now belongs at the end of the updated_from list. Its
    // new time here would make a caller that continues from the last one skip those in between.
    if (!row || (params.updated_from && row.updated_at !== updated_at)) return [];
    return [list.toPublic(row, mode)];
  });
  return NextResponse.json(formatPaginatedResponse(records, page.count ?? 0, pagination));
}
