import { NextResponse } from "next/server";
import * as z from "zod";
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

function applySorting<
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

function applySortingAndPagination<
  TQuery extends {
    order(col: string, opts: { ascending: boolean; nullsFirst?: boolean }): TQuery;
    range(from: number, to: number): TQuery;
  },
>(query: TQuery, sortRules: readonly SortRule<string>[], pagination: PaginationParams): TQuery {
  // Ties (or no sort at all) would come back in any order, so pages could repeat or skip rows:
  // the unique id always breaks them.
  const stableRules = sortRules.some((rule) => rule.col === "id")
    ? sortRules
    : [...sortRules, { col: "id", ascending: false }];
  return applySorting(query, stableRules).range(
    pagination.offset,
    pagination.offset + pagination.pageSize - 1,
  );
}

/** A filterable read of one table or view, as `supabase.from(...).select(...)` returns it. */
export type TableQuery = ReturnType<ReturnType<typeof supabase.from>["select"]>;

/** Every table and view these queries may read; each one is filtered by the caller's factory. */
type TenantTable =
  | "centers"
  | "users_view"
  | `${"automatic" | "manual"}_${"entries" | "weighments" | "changelogs"}_view`;

const MAX_INT4 = 2_147_483_647;
/** PostgREST's "Requested range not satisfiable": the offset is past the last row. */
const PAGE_PAST_END = "PGRST103";

const commaSeparatedIdsSchema = z
  .string()
  .transform((val) =>
    val
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n) && n > 0),
  )
  .pipe(z.array(z.int32().positive()));

/**
 * The ids an id filter asks for: null when no filter was sent, and an empty list, which
 * matches no row, when one was sent but holds no usable id.
 */
export function parseIdFilter(paramValue: string | null | undefined): number[] | null {
  const trimmed = paramValue?.trim();
  if (!trimmed || trimmed === "all") return null;
  const parsed = commaSeparatedIdsSchema.safeParse(trimmed);
  return parsed.success ? parsed.data : [];
}

export function applyCommaSeparatedIdFilter(
  query: TableQuery,
  paramValue: string | null | undefined,
  column: string,
): TableQuery {
  const ids = parseIdFilter(paramValue);
  return ids === null ? query : query.in(column, ids);
}

export function applyCommaSeparatedEnumFilter<T extends string>(
  query: TableQuery,
  paramValue: string | null | undefined,
  column: string,
  schema: z.ZodType<T>,
): TableQuery {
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

interface EnumColumnConfig {
  column: string;
  values: readonly string[];
}

interface BaseEntityQueryConfig {
  table: TenantTable;
  select?: string;
  searchColumns?: readonly string[];
  integerColumns?: readonly string[];
  numericColumns?: readonly string[];
  enumColumns?: readonly EnumColumnConfig[];
  integerFilterColumns?: readonly string[];
  applyCustomFilters?: (query: TableQuery, searchParams: URLSearchParams) => TableQuery;
}

export interface PaginatedEntityQueryOptions<TCol extends string> extends BaseEntityQueryConfig {
  request: Request;
  factoryId: number;
  allowedSortColumns: readonly TCol[];
  defaultSort: SortRule<TCol>;
}

/** Base query for a table: tenant isolation, search, date range and custom filters. */
function buildBaseEntityQuery({
  table,
  select = "*",
  searchColumns = [],
  integerColumns = [],
  numericColumns = [],
  enumColumns = [],
  integerFilterColumns = [],
  applyCustomFilters,
  factoryId,
  searchParams,
  countExact,
}: BaseEntityQueryConfig & {
  factoryId: number;
  searchParams: URLSearchParams;
  countExact: boolean;
}) {
  let query: TableQuery = countExact
    ? supabase.from(table).select(select, { count: "exact" })
    : supabase.from(table).select(select);

  query = query.eq("factory_id", factoryId);

  const rawSearch = searchParams.get("search")?.trim() ?? "";
  const search = sanitizePostgrestSearch(rawSearch);
  if (search) {
    const conditions: string[] = [];

    for (const col of searchColumns) {
      conditions.push(`${col}.ilike.%${search}%`);
    }

    // Integer columns with EQ (raw digits bounded to PostgreSQL int4)
    const parsedInt = /^\d+$/.test(rawSearch) ? Number(rawSearch) : NaN;
    const isValidInt4 = Number.isInteger(parsedInt) && parsedInt >= 0 && parsedInt <= MAX_INT4;
    if (integerColumns.length > 0 && isValidInt4) {
      for (const col of integerColumns) {
        conditions.push(`${col}.eq.${parsedInt}`);
      }
    }

    // Numeric columns with EQ (strict decimal number only)
    if (numericColumns.length > 0 && /^-?\d+(\.\d+)?$/.test(rawSearch)) {
      const num = Number(rawSearch);
      if (Number.isFinite(num)) {
        for (const col of numericColumns) {
          conditions.push(`${col}.eq.${num}`);
        }
      }
    }

    // Enum columns with IN (case-insensitive substring match against enum values)
    if (enumColumns.length > 0) {
      const lowerSearch = rawSearch.toLowerCase();
      for (const { column, values } of enumColumns) {
        const matches = values.filter((val) => val.toLowerCase().includes(lowerSearch));
        if (matches.length > 0) {
          conditions.push(`${column}.in.(${matches.join(",")})`);
        }
      }
    }

    if (conditions.length === 1 && searchColumns.length === 1) {
      query = query.ilike(searchColumns[0], `%${search}%`);
    } else if (conditions.length > 0) {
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

async function buildPaginatedEntityResult<TCol extends string, TData = unknown>({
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
    return formatPaginatedResponse<TData>([], total.count ?? 0, pagination);
  }
  if (error) {
    throw new Error(error.message);
  }

  return formatPaginatedResponse<TData>(data as TData[], count ?? 0, pagination);
}

async function buildAllEntityResult<TCol extends string, TData = unknown>({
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

  return { data: data as TData[] };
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
