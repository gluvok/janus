import "server-only";
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import type { OperationalMode } from "@/lib/rbac";
import { internalError } from "../errors";
import { applyDateRange } from "./date-range";
import {
  applyCommaSeparatedEnumFilter,
  applyCommaSeparatedIdFilter,
  type TableQuery,
} from "./filters";
import {
  emptyPageWithTotal,
  formatPaginatedResponse,
  PAGE_PAST_END,
  parsePagination,
  type PaginatedResult,
} from "./pagination";
import { resolveRelationIds } from "./relation-search";
import { applySearch, type EnumColumnConfig, type RelationIds, type SearchColumns } from "./search";
import { applySorting, applySortingAndPagination, parseSorting, type SortRule } from "./sorting";

/** Every table and view these queries may read; each one is filtered by the caller's factory. */
type TenantTable =
  | "centers"
  | "users"
  | "users_view"
  | `${OperationalMode}_${"entries" | "weighments" | "changes"}_view`;

interface BaseEntityQueryConfig extends SearchColumns {
  table: TenantTable;
  select?: string;
  /** Columns filtered by a comma-separated id list in the query param of the same name. */
  integerFilterColumns?: readonly string[];
  /** Columns filtered by a comma-separated list of allowed values, likewise. */
  enumFilterColumns?: readonly EnumColumnConfig[];
}

interface PaginatedEntityQueryOptions<TCol extends string> extends BaseEntityQueryConfig {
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
  count,
  relationIds,
  ...searchColumns
}: BaseEntityQueryConfig & {
  factoryId: number;
  searchParams: URLSearchParams;
  /** "rows" reads the rows only, "page" also counts them, "total" only counts. */
  count: "rows" | "page" | "total";
  relationIds: RelationIds;
}) {
  let query: TableQuery = supabase
    .from(table)
    .select(select, count === "rows" ? undefined : { count: "exact", head: count === "total" });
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

async function buildPaginatedEntityResult<TCol extends string, TData = unknown>({
  allowedSortColumns,
  defaultSort,
  ...base
}: EntityQueryArgs<TCol>): Promise<PaginatedResult<TData>> {
  const pagination = parsePagination(base.searchParams);
  const sortRules = parseSorting(base.searchParams, allowedSortColumns, defaultSort);
  const search = base.searchParams.get("search");
  const relationIds = await resolveRelationIds(base.factoryId, search, base.relationSearch);

  const { data, count, error } = await applySortingAndPagination(
    buildBaseEntityQuery({ ...base, count: "page", relationIds }),
    sortRules,
    pagination,
  );
  if (error?.code === PAGE_PAST_END) {
    return emptyPageWithTotal<TData>(
      buildBaseEntityQuery({ ...base, count: "total", relationIds }),
      pagination,
      `[${base.table}] Count failed`,
    );
  }
  if (error) internalError(`[${base.table}] Query failed`, error);

  return formatPaginatedResponse<TData>(data as TData[], count ?? 0, pagination);
}

async function buildAllEntityResult<TCol extends string, TData = unknown>({
  allowedSortColumns,
  defaultSort,
  ...base
}: EntityQueryArgs<TCol>): Promise<{ data: TData[] }> {
  const sortRules = parseSorting(base.searchParams, allowedSortColumns, defaultSort);
  const search = base.searchParams.get("search");
  const relationIds = await resolveRelationIds(base.factoryId, search, base.relationSearch);
  const { data, error } = await applySorting(
    buildBaseEntityQuery({ ...base, count: "rows", relationIds }),
    sortRules.length > 0 ? sortRules : [defaultSort],
  );
  if (error) internalError(`[${base.table}] Query failed`, error);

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
