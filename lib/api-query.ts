import { NextResponse } from "next/server";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import {
  parsePagination,
  parseSorting,
  applyDateRange,
  formatPaginatedResponse,
  sanitizePostgrestSearch,
  type SortRule,
  type PaginationParams,
  type PaginatedResult,
} from "./api-query-params";

export * from "./api-query-params";

export function applySorting<
  TQuery extends {
    order(col: string, opts: { ascending: boolean; nullsFirst?: boolean }): TQuery;
  },
>(query: TQuery, sortRules: readonly SortRule<string>[]): TQuery {
  let updated = query;
  for (const rule of sortRules) {
    // Empty values sort last in both directions (PostgREST puts them first when descending).
    updated = updated.order(rule.col, { ascending: rule.ascending, nullsFirst: false });
  }
  return updated;
}

export function applySortingAndPagination<
  TQuery extends {
    order(col: string, opts: { ascending: boolean; nullsFirst?: boolean }): TQuery;
    range(from: number, to: number): TQuery;
  },
>(query: TQuery, sortRules: readonly SortRule<string>[], pagination: PaginationParams): TQuery {
  return applySorting(query, sortRules).range(
    pagination.offset,
    pagination.offset + pagination.pageSize - 1,
  );
}

const TABLE_FACTORY_COLUMNS: Record<string, string> = {
  centers: "factory_id",
  users: "factory_id",
  factories: "id",
  automatic_entries_view: "factory_id",
  manual_entries_view: "factory_id",
  automatic_weighments_view: "factory_id",
  manual_weighments_view: "factory_id",
  automatic_changelogs_view: "factory_id",
  manual_changelogs_view: "factory_id",
};

const MAX_INT4 = 2_147_483_647;
/** PostgREST's "Requested range not satisfiable": the offset is past the last row. */
const PAGE_PAST_END = "PGRST103";

export const commaSeparatedIdsSchema = z
  .string()
  .transform((val) =>
    val
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n) && n > 0),
  )
  .pipe(z.array(z.int32().positive()));

export function applyCommaSeparatedIdFilter(
  query: any,
  paramValue: string | null | undefined,
  column: string,
): any {
  const trimmed = paramValue?.trim();
  if (!trimmed || trimmed === "all") return query;
  const parsed = commaSeparatedIdsSchema.safeParse(trimmed);
  if (parsed.success && parsed.data.length > 0) {
    return query.in(column, parsed.data);
  }
  return query;
}

export function applyCommaSeparatedEnumFilter<T extends string>(
  query: any,
  paramValue: string | null | undefined,
  column: string,
  schema: z.ZodType<T>,
): any {
  const trimmed = paramValue?.trim();
  if (!trimmed || trimmed === "all") return query;
  const values = trimmed
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => schema.safeParse(s))
    .filter((r): r is { success: true; data: T } => r.success)
    .map((r) => r.data);
  if (values.length === 1) {
    return query.eq(column, values[0]);
  }
  if (values.length > 1) {
    return query.in(column, values);
  }
  return query;
}

export interface EnumColumnConfig {
  column: string;
  values: readonly string[];
}

export interface BaseEntityQueryConfig {
  table: string;
  select?: string;
  searchColumns?: readonly string[];
  textColumns?: readonly string[];
  integerColumns?: readonly string[];
  numericColumns?: readonly string[];
  enumColumns?: readonly EnumColumnConfig[];
  integerFilterColumns?: readonly string[];
  extraOrConditions?: readonly string[];
  applyCustomFilters?: (query: any, searchParams: URLSearchParams) => any;
}

export interface PaginatedEntityQueryOptions<TCol extends string> extends BaseEntityQueryConfig {
  request: Request;
  factoryId: number;
  allowedSortColumns: readonly TCol[];
  defaultSort: SortRule<TCol>;
}

/** Base query for a table: tenant isolation, search, date range and custom filters. */
export function buildBaseEntityQuery({
  table,
  select = "*",
  searchColumns = [],
  textColumns = [],
  integerColumns = [],
  numericColumns = [],
  enumColumns = [],
  integerFilterColumns = [],
  extraOrConditions = [],
  applyCustomFilters,
  factoryId,
  searchParams,
  countExact,
}: BaseEntityQueryConfig & {
  factoryId: number;
  searchParams: URLSearchParams;
  countExact: boolean;
}) {
  let query: any = countExact
    ? supabase.from(table).select(select, { count: "exact" })
    : supabase.from(table).select(select);

  const factoryColumn = TABLE_FACTORY_COLUMNS[table];
  if (factoryColumn) {
    query = query.eq(factoryColumn, factoryId);
  }

  if (table === "users") {
    query = query.is("deleted_at", null);
  }

  const rawSearch = searchParams.get("search")?.trim();
  const search = rawSearch ? sanitizePostgrestSearch(rawSearch) : "";
  if (search) {
    const conditions: string[] = [];

    const allTextCols = [...textColumns, ...searchColumns];
    for (const col of allTextCols) {
      conditions.push(`${col}.ilike.%${search}%`);
    }

    // Integer columns with EQ (raw digits bounded to PostgreSQL int4)
    const parsedInt = /^\d+$/.test(rawSearch!) ? Number(rawSearch) : NaN;
    const isValidInt4 = Number.isInteger(parsedInt) && parsedInt >= 0 && parsedInt <= MAX_INT4;
    if (integerColumns.length > 0 && isValidInt4) {
      for (const col of integerColumns) {
        conditions.push(`${col}.eq.${parsedInt}`);
      }
    }

    // Numeric columns with EQ (strict decimal number only)
    if (numericColumns.length > 0 && /^-?\d+(\.\d+)?$/.test(rawSearch!)) {
      const num = Number(rawSearch);
      if (Number.isFinite(num)) {
        for (const col of numericColumns) {
          conditions.push(`${col}.eq.${num}`);
        }
      }
    }

    // Enum columns with IN (case-insensitive substring match against enum values)
    if (enumColumns.length > 0) {
      const lowerSearch = rawSearch!.toLowerCase();
      for (const { column, values } of enumColumns) {
        const matches = values.filter((val) => val.toLowerCase().includes(lowerSearch));
        if (matches.length > 0) {
          conditions.push(`${column}.in.(${matches.join(",")})`);
        }
      }
    }

    if (extraOrConditions.length > 0) {
      conditions.push(...extraOrConditions);
    }

    if (conditions.length === 1 && allTextCols.length === 1 && conditions[0].includes(".ilike.")) {
      query = query.ilike(allTextCols[0], `%${search}%`);
    } else if (
      conditions.length === 1 &&
      integerColumns.length === 1 &&
      isValidInt4 &&
      conditions[0] === `${integerColumns[0]}.eq.${parsedInt}`
    ) {
      query = query.eq(integerColumns[0], parsedInt);
    } else if (conditions.length >= 1) {
      query = query.or(conditions.join(","));
    }
  }

  query = applyDateRange(query, searchParams);

  for (const col of integerFilterColumns) {
    query = applyCommaSeparatedIdFilter(query, searchParams.get(col), col);
  }

  if (applyCustomFilters) {
    query = applyCustomFilters(query, searchParams);
  }

  return query;
}

type EntityQueryArgs<TCol extends string> = Omit<PaginatedEntityQueryOptions<TCol>, "request"> & {
  searchParams: URLSearchParams;
};

export async function buildPaginatedEntityResult<TCol extends string, TData = unknown>({
  allowedSortColumns,
  defaultSort,
  ...base
}: EntityQueryArgs<TCol>): Promise<PaginatedResult<TData>> {
  const pagination = parsePagination(base.searchParams);
  const sortRules = parseSorting(base.searchParams, allowedSortColumns, defaultSort);

  const query = applySortingAndPagination(
    buildBaseEntityQuery({ ...base, countExact: true }),
    sortRules,
    pagination,
  );

  const { data, count, error } = await query;
  if (error?.code === PAGE_PAST_END) {
    // Rows were removed, or the page came from saved table state. Answer with an empty page
    // and the real total so the client can move to the last page.
    const total = await buildBaseEntityQuery({ ...base, countExact: true }).range(0, 0);
    if (total.error) {
      throw new Error(total.error.message);
    }
    return formatPaginatedResponse<TData>([], total.count, pagination);
  }
  if (error) {
    throw new Error(error.message);
  }

  return formatPaginatedResponse<TData>(data as TData[] | null, count, pagination);
}

export async function buildAllEntityResult<TCol extends string, TData = unknown>({
  allowedSortColumns,
  defaultSort,
  ...base
}: EntityQueryArgs<TCol>): Promise<{ data: TData[] }> {
  const sortRules = parseSorting(base.searchParams, allowedSortColumns, defaultSort);
  const query = applySorting(
    buildBaseEntityQuery({ ...base, countExact: false }),
    sortRules.length > 0 ? sortRules : [defaultSort],
  );

  const { data, error } = await query;
  if (error) {
    throw new Error(error.message);
  }

  return { data: (data ?? []) as TData[] };
}

/**
 * Route-handler entry points. Call them inside `handleApiRoute`, which turns a thrown query
 * error into a logged 500. `factoryId` must come from the verified session.
 */
export async function executePaginatedEntityQuery<TCol extends string, TData = unknown>({
  request,
  ...options
}: PaginatedEntityQueryOptions<TCol>): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  return NextResponse.json(
    await buildPaginatedEntityResult<TCol, TData>({ ...options, searchParams }),
  );
}

export async function executeAllEntityQuery<TCol extends string, TData = unknown>({
  request,
  ...options
}: PaginatedEntityQueryOptions<TCol>): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  return NextResponse.json(await buildAllEntityResult<TCol, TData>({ ...options, searchParams }));
}
