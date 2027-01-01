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
  /** The time the date filter reads. */
  dateColumn?: string;
  /** Columns filtered by a comma-separated id list in the query param of the same name. */
  integerFilterColumns?: readonly string[];
  /** Columns filtered by a comma-separated list of allowed values, likewise. */
  enumFilterColumns?: readonly EnumColumnConfig[];
}

interface EntityQueryOptions<TCol extends string> extends BaseEntityQueryConfig {
  request: Request;
  /** Must come from the verified session or key. */
  factoryId: number;
  allowedSortColumns: readonly TCol[];
  defaultSort: SortRule<NoInfer<TCol>>;
  /** Lets `all=true` ask for every matching row. Only for lists that stay short. */
  allowAll?: boolean;
}

/** Base query for a table: tenant isolation, search, date range and column filters. */
function buildBaseEntityQuery({
  table,
  select = "*",
  dateColumn,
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
  query = applyDateRange(query, searchParams, dateColumn);

  for (const col of integerFilterColumns) {
    query = applyCommaSeparatedIdFilter(query, searchParams.get(col), col);
  }
  for (const { column, values } of enumFilterColumns) {
    query = applyCommaSeparatedEnumFilter(query, searchParams.get(column), column, values);
  }

  return query;
}

/**
 * One page of a table, as the request's search, filters and sort ask for it. Call it inside
 * `handleApiRoute`, which turns a thrown query error into a logged 500.
 */
export async function executeEntityQuery<TCol extends string>({
  request,
  allowedSortColumns,
  defaultSort,
  allowAll = false,
  ...config
}: EntityQueryOptions<TCol>): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const sortRules = parseSorting(searchParams, allowedSortColumns, defaultSort);
  const relationIds = await resolveRelationIds(
    config.factoryId,
    searchParams.get("search"),
    config.relationSearch,
  );
  const buildQuery = (count: "rows" | "page" | "total") =>
    buildBaseEntityQuery({ ...config, searchParams, relationIds, count });

  if (allowAll && searchParams.get("all") === "true") {
    const { data, error } = await applySorting(
      buildQuery("rows"),
      sortRules.length > 0 ? sortRules : [defaultSort],
    );
    if (error) internalError(`[${config.table}] Query failed`, error);
    return NextResponse.json({ data });
  }

  const pagination = parsePagination(searchParams);
  const { data, count, error } = await applySortingAndPagination(
    buildQuery("page"),
    sortRules,
    pagination,
  );
  if (error?.code === PAGE_PAST_END) {
    return NextResponse.json(
      await emptyPageWithTotal(buildQuery("total"), pagination, `[${config.table}] Count failed`),
    );
  }
  if (error) internalError(`[${config.table}] Query failed`, error);

  return NextResponse.json(formatPaginatedResponse(data, count ?? 0, pagination));
}
