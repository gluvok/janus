import "server-only";
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  applyCommaSeparatedEnumFilter,
  applyCommaSeparatedIdFilter,
  applyDateRange,
  type TableQuery,
} from "./filters";
import { formatPaginatedResponse, parsePagination, type PaginatedResult } from "./pagination";
import { resolveRelationIds } from "./relation-search";
import { applySearch, type EnumColumnConfig, type RelationIds, type SearchColumns } from "./search";
import { applySorting, applySortingAndPagination, parseSorting, type SortRule } from "./sorting";

/** Every table and view these queries may read; each one is filtered by the caller's factory. */
type TenantTable =
  | "centers"
  | "users_view"
  | `${"automatic" | "manual"}_${"entries" | "weighments" | "changelogs"}_view`;

/** PostgREST's "Requested range not satisfiable": the offset is past the last row. */
const PAGE_PAST_END = "PGRST103";

interface BaseEntityQueryConfig extends SearchColumns {
  table: TenantTable;
  select?: string;
  /** Columns filtered by a comma-separated id list in the query param of the same name. */
  integerFilterColumns?: readonly string[];
  /** Columns filtered by a comma-separated list of allowed values, likewise. */
  enumFilterColumns?: readonly EnumColumnConfig[];
}

export interface PaginatedEntityQueryOptions<TCol extends string> extends BaseEntityQueryConfig {
  request: Request;
  factoryId: number;
  allowedSortColumns: readonly TCol[];
  defaultSort: SortRule<TCol>;
}

/** Base query for a table: tenant isolation, search, date range and column filters. */
function buildBaseEntityQuery({
  table,
  select = "*",
  integerFilterColumns = [],
  enumFilterColumns = [],
  factoryId,
  searchParams,
  countExact,
  relationIds,
  ...searchColumns
}: BaseEntityQueryConfig & {
  factoryId: number;
  searchParams: URLSearchParams;
  countExact: boolean;
  relationIds: RelationIds;
}) {
  let query: TableQuery = countExact
    ? supabase.from(table).select(select, { count: "exact" })
    : supabase.from(table).select(select);

  query = query.eq("factory_id", factoryId);

  query = applySearch(query, searchParams.get("search"), { ...searchColumns, relationIds });
  query = applyDateRange(query, searchParams);

  for (const col of integerFilterColumns) {
    query = applyCommaSeparatedIdFilter(query, searchParams.get(col), col);
  }
  for (const { column, values } of enumFilterColumns) {
    query = applyCommaSeparatedEnumFilter(query, searchParams.get(column), column, values);
  }

  return query;
}

type EntityQueryArgs<TCol extends string> = Omit<PaginatedEntityQueryOptions<TCol>, "request"> & {
  searchParams: URLSearchParams;
};

/** The ids a search matches by center or user name, looked up once per request. */
function searchRelationIds({
  factoryId,
  searchParams,
  relationSearch = [],
}: Pick<EntityQueryArgs<string>, "factoryId" | "searchParams" | "relationSearch">) {
  return resolveRelationIds(factoryId, searchParams.get("search"), relationSearch);
}

async function buildPaginatedEntityResult<TCol extends string, TData = unknown>({
  allowedSortColumns,
  defaultSort,
  ...base
}: EntityQueryArgs<TCol>): Promise<PaginatedResult<TData>> {
  const pagination = parsePagination(base.searchParams);
  const sortRules = parseSorting(base.searchParams, allowedSortColumns, defaultSort);
  const queryArgs = { ...base, countExact: true, relationIds: await searchRelationIds(base) };

  const query = applySortingAndPagination(buildBaseEntityQuery(queryArgs), sortRules, pagination);

  const { data, count, error } = await query;
  if (error?.code === PAGE_PAST_END) {
    // Rows were removed, or the page came from saved table state. Answer with an empty page
    // and the real total so the client can move to the last page.
    const total = await buildBaseEntityQuery(queryArgs).range(0, 0);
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
  const relationIds = await searchRelationIds(base);
  const query = applySorting(
    buildBaseEntityQuery({ ...base, countExact: false, relationIds }),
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

/** Every matching row when the request asks for `all=true`, otherwise one page. */
export async function executeEntityQuery<TCol extends string, TData = unknown>({
  request,
  ...options
}: PaginatedEntityQueryOptions<TCol>): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const result =
    searchParams.get("all") === "true"
      ? await buildAllEntityResult<TCol, TData>({ ...options, searchParams })
      : await buildPaginatedEntityResult<TCol, TData>({ ...options, searchParams });
  return NextResponse.json(result);
}
