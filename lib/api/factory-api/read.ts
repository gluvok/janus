import "server-only";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import * as z from "zod";
import { supabase } from "@/lib/supabase";
import { ENTRY_TYPES, type Entry } from "@/lib/schemas/entries";
import { WEIGHMENT_TYPES, type Weighment } from "@/lib/schemas/weighments";
import { ServiceError } from "../errors";
import { parseInput } from "../request";
import {
  applyCommaSeparatedEnumFilter,
  applyCommaSeparatedIdFilter,
  type TableQuery,
} from "../query/filters";
import { formatPaginatedResponse } from "../query/pagination";
import { sanitizePostgrestSearch } from "../query/search";
import { toPublicEntry, toPublicWeighment, type Mode } from "./serialize";

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;
/** The most ids one id filter takes, keeping the query PostgREST receives a sane length. */
export const MAX_IDS = 100;

/** PostgREST's "Requested range not satisfiable": the page is past the last row. */
const PAGE_PAST_END = "PGRST103";

/** One v1 list: the view it reads per mode and the filters it takes. */
export interface RecordList<TRow> {
  views: Record<Mode, `${Mode}_${"entries" | "weighments"}_view`>;
  /** Id columns, each filtered by a comma-separated list in the query param of the same name. */
  idFilters: readonly string[];
  types: readonly string[];
  toPublic: (row: TRow, mode: Mode) => unknown;
}

export const weighmentsList: RecordList<Weighment> = {
  views: { automatic: "automatic_weighments_view", manual: "manual_weighments_view" },
  idFilters: ["id", "in_center_id", "out_center_id"],
  types: WEIGHMENT_TYPES,
  toPublic: toPublicWeighment,
};

export const entriesList: RecordList<Entry> = {
  views: { automatic: "automatic_entries_view", manual: "manual_entries_view" },
  idFilters: ["id", "center_id"],
  types: ENTRY_TYPES,
  toPublic: toPublicEntry,
};

const isoDate = (name: string) =>
  z.union([z.iso.date(), z.iso.datetime({ offset: true })], {
    error: `${name} must be an ISO 8601 date or date-time, such as 2026-12-14 or 2026-12-14T05:30:00Z.`,
  });

const commaList = <T extends z.ZodType>(item: T, message: string, max: number) =>
  z.string().transform((value, ctx) => {
    const parsed = z
      .array(item)
      .min(1)
      .max(max)
      .safeParse(value.split(",").map((part) => part.trim()));
    if (parsed.success) return parsed.data;
    ctx.addIssue({ code: "custom", message });
    return z.NEVER;
  });

const wholeNumber = (message: string, max: number) =>
  z.coerce
    .number({ error: message })
    .pipe(z.int({ error: message }).min(1, { error: message }).max(max, { error: message }));

function paramsSchema(list: RecordList<never>) {
  const shape: Record<string, z.ZodType> = {
    sort: z.enum(["asc", "desc"], { error: "sort must be asc or desc." }).default("desc"),
    from: isoDate("from").optional(),
    to: isoDate("to").optional(),
    page: wholeNumber("page must be a whole number from 1.", Number.MAX_SAFE_INTEGER).default(1),
    page_size: wholeNumber(
      `page_size must be a whole number from 1 to ${MAX_PAGE_SIZE}.`,
      MAX_PAGE_SIZE,
    ).default(DEFAULT_PAGE_SIZE),
    vehicle_number: z
      .string()
      .max(20, { error: "vehicle_number must be at most 20 characters." })
      // The search can't carry PostgREST's syntax characters, so a value of only those is empty.
      .transform((value) => sanitizePostgrestSearch(value.trim()))
      .refine((value) => value.length > 0, {
        error: "vehicle_number must hold at least one letter or digit.",
      })
      .optional(),
    type: commaList(
      z.enum(list.types as [string, ...string[]]),
      `type must be a comma-separated list of: ${list.types.join(", ")}.`,
      // A repeated value is harmless, so only the values are checked, not how many.
      Number.MAX_SAFE_INTEGER,
    ).optional(),
  };
  for (const name of list.idFilters) {
    shape[name] = commaList(
      z
        .string()
        .regex(/^[1-9]\d{0,9}$/)
        .transform(Number)
        .pipe(z.int32()),
      `${name} must be a comma-separated list of up to ${MAX_IDS} ids.`,
      MAX_IDS,
    ).optional();
  }
  return z.strictObject(shape, {
    error: (issue) =>
      issue.code === "unrecognized_keys"
        ? `Unknown parameter: ${issue.keys.join(", ")}.`
        : undefined,
  });
}

interface Params {
  sort: "asc" | "desc";
  from?: string;
  to?: string;
  page: number;
  page_size: number;
  vehicle_number?: string;
  type?: string[];
  [idFilter: string]: unknown;
}

/** A query string as one value per name: a repeated parameter is the caller's mistake. */
function singleValuedParams(searchParams: URLSearchParams): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [name, value] of searchParams) {
    if (Object.hasOwn(params, name)) {
      throw new ServiceError(
        `${name} was sent more than once: send it once, as a comma-separated list where it takes several values.`,
        StatusCodes.BAD_REQUEST,
      );
    }
    params[name] = value;
  }
  return params;
}

const isDateOnly = (value: string) => !value.includes("T");

/** The first moment after a date-only `to`, so every microsecond of that day is inside it. */
function dayAfter(date: string): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString();
}

function filteredQuery(
  list: RecordList<never>,
  mode: Mode,
  params: Params,
  factoryId: number,
  now: string,
  head = false,
): TableQuery {
  let query: TableQuery = supabase
    .from(list.views[mode])
    .select("*", { count: "exact", head })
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
  query = isDateOnly(to) ? query.lt("created_at", dayAfter(to)) : query.lte("created_at", to);

  if (params.vehicle_number) query = query.ilike("vehicle_number", `%${params.vehicle_number}%`);
  if (params.type) {
    query = applyCommaSeparatedEnumFilter(query, params.type.join(","), "type", list.types);
  }
  for (const name of list.idFilters) {
    const ids = params[name] as number[] | undefined;
    if (ids) query = applyCommaSeparatedIdFilter(query, ids.join(","), name);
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
  mode: Mode,
): Promise<NextResponse> {
  const raw = singleValuedParams(new URL(request.url).searchParams);
  const generic = list as unknown as RecordList<never>;
  const params = parseInput(paramsSchema(generic), raw) as Params;
  const now = new Date().toISOString();
  const pagination = {
    page: params.page,
    pageSize: params.page_size,
    offset: (params.page - 1) * params.page_size,
  };
  const ascending = params.sort === "asc";

  const { data, count, error } = await filteredQuery(generic, mode, params, factoryId, now)
    .order("created_at", { ascending })
    // Rows created at the same moment would otherwise come back in any order across pages.
    .order("id", { ascending })
    .range(pagination.offset, pagination.offset + pagination.pageSize - 1);

  if (error?.code === PAGE_PAST_END) {
    // The page is past the last row: an empty page, with the real total.
    const total = await filteredQuery(generic, mode, params, factoryId, now, true);
    if (total.error) throw new Error(`[readRecords] ${total.error.message}`);
    return NextResponse.json(formatPaginatedResponse([], total.count ?? 0, pagination));
  }
  if (error) {
    throw new Error(`[readRecords] ${list.views[mode]}: ${error.message}`);
  }

  const rows = (data ?? []) as unknown as TRow[];
  return NextResponse.json(
    formatPaginatedResponse(
      rows.map((row) => list.toPublic(row, mode)),
      count ?? 0,
      pagination,
    ),
  );
}
