// One list read: factory scope, search, facets, date range, multi-sort and a page, in two
// queries (rows, count). Replaces lib/api/query/entity-query.ts and the PostgREST views.
// Values only ever reach SQL as bound parameters; identifiers come from the source's column map.
import type { db as defaultDb } from "void/db";
import { and, type SQL, type SQLWrapper, sql } from "void/db";

import {
  normalizeSearch,
  parseDateRange,
  parseEnumFilter,
  parseIdFilter,
  parsePagination,
  parseSorting,
  parseTextIdFilter,
  type SortRule,
} from "./parse.ts";

export type ListDb = typeof defaultDb;

/** The slice of a Drizzle `.$dynamic()` select the engine composes. */
export interface ListQuery<T> {
  where(where: SQL | undefined): ListQuery<T>;
  orderBy(...columns: SQL[]): ListQuery<T>;
  limit(limit: number): ListQuery<T>;
  offset(offset: number): ListQuery<T>;
  all(): Promise<T[]>;
  toSQL(): { sql: string; params: unknown[] };
}

/**
 * The search term inside a search condition. The engine binds the term once, as the statement's
 * first parameter, so every later use reads it back as ?1 (D1 allows 100 parameters, F9).
 * runList checks the slot and refuses a source that binds anything before it.
 */
export const SEARCH_TERM = sql`?1`;

export interface ListSource<TRaw, TRow> {
  /** Projection plus joins, with no WHERE; must bind no parameter (the term must be ?1). */
  rows(db: ListDb): ListQuery<TRaw>;
  /** `{ n: count() }` over the same joins. */
  count(db: ListDb): ListQuery<{ n: number }>;
  /** Required: restricts rows to the session factory. The engine always applies it. */
  scope(factoryId: number): SQL;
  /** Sortable columns by query name. */
  sortColumns: Readonly<Record<string, SQLWrapper>>;
  defaultSort: SortRule;
  /** Unique tie-break column, sorted descending after the requested rules. */
  idColumn: SQLWrapper;
  /** Facets by query param name. */
  idFilters: Readonly<Record<string, SQLWrapper>>;
  enumFilters: Readonly<Record<string, { column: SQLWrapper; values: readonly string[] }>>;
  textIdFilters: Readonly<Record<string, SQLWrapper>>;
  textFilters?: Readonly<Record<string, SQLWrapper>>;
  dateColumn: SQLWrapper;
  search: {
    /** Text columns matched by substring; the first one binds the term. Enum columns go here. */
    text: readonly [SQLWrapper, ...SQLWrapper[]];
    /** Matched when the term is a whole number within int32. */
    integer: readonly SQLWrapper[];
    /** Matched when the term is a decimal number. */
    numeric: readonly SQLWrapper[];
    /** Conditions over SEARCH_TERM, e.g. `center_id IN (SELECT … WHERE instr(…, ?1))`. */
    relations: readonly ((factoryId: number) => SQL)[];
  };
  toRow(raw: TRaw): TRow;
}

export interface ListResult<TRow> {
  data: TRow[];
  total_count: number;
  page: number;
  page_size: number;
  total_pages: number;
}

const MAX_INT32 = 2_147_483_647;
const contains = (column: SQLWrapper, term: SQL | string) =>
  sql`instr(lower(${column}), lower(${term})) > 0`;
const inJson = (column: SQLWrapper, values: readonly (number | string)[]) =>
  sql`${column} IN (SELECT value FROM json_each(${JSON.stringify(values)}))`;

function searchCondition<TRaw, TRow>(
  { search }: ListSource<TRaw, TRow>,
  term: string,
  factoryId: number,
): SQL | undefined {
  const [first, ...rest] = search.text;
  const conditions = [contains(first, term), ...rest.map((col) => contains(col, SEARCH_TERM))];
  const asInt = /^\d+$/.test(term) ? Number(term) : Number.NaN;
  if (asInt <= MAX_INT32) {
    conditions.push(...search.integer.map((col) => sql`${col} = CAST(${SEARCH_TERM} AS INTEGER)`));
  }
  if (/^-?\d+(\.\d+)?$/.test(term)) {
    conditions.push(...search.numeric.map((col) => sql`${col} = CAST(${SEARCH_TERM} AS REAL)`));
  }
  conditions.push(...search.relations.map((relation) => relation(factoryId)));
  return sql`(${sql.join(conditions, sql` OR `)})`;
}

const CONTRACT =
  "its rows and count queries must hold projection and joins only: no WHERE, no bound value (SEARCH_TERM is ?1).";
const WHERE_PROBE = " where 1 = 1";
const TERM_SLOT = /\?1(?!\d)/;

/**
 * Checks the source contract on fresh, unfiltered queries. `.where()` replaces a WHERE already
 * set, so a source that has one would lose it; and a `?` in the joins would take the place of ?1.
 */
function assertSourceShape<TRaw, TRow>(
  db: ListDb,
  source: ListSource<TRaw, TRow>,
  term: string | null,
) {
  for (const make of [() => source.rows(db), () => source.count(db)]) {
    const plain = make().toSQL().sql;
    if (
      make()
        .where(sql`1 = 1`)
        .toSQL()
        .sql.replace(WHERE_PROBE, "") !== plain
    ) {
      throw new Error(`List source query already has a WHERE: ${CONTRACT}`);
    }
    if (term !== null && plain.includes("?")) {
      throw new Error(`List source binds a parameter before the search term: ${CONTRACT}`);
    }
  }
}

/** The term is the statement's first bound value; without a term, nothing may read ?1. */
function assertTermSlot(
  term: string | null,
  statements: readonly { toSQL(): { sql: string; params: unknown[] } }[],
) {
  for (const { sql: text, params } of statements.map((statement) => statement.toSQL())) {
    if (term === null ? TERM_SLOT.test(text) : params[0] !== term) {
      throw new Error(
        term === null
          ? "List source reads the search term (?1) but there is no search term."
          : `List source binds a parameter before the search term: ${CONTRACT}`,
      );
    }
  }
}

function facetConditions<TRaw, TRow>(source: ListSource<TRaw, TRow>, params: URLSearchParams) {
  const conditions: SQL[] = [];
  for (const [name, column] of Object.entries(source.idFilters)) {
    const ids = parseIdFilter(params.get(name));
    if (ids) conditions.push(inJson(column, ids));
  }
  for (const [name, { column, values }] of Object.entries(source.enumFilters)) {
    const picked = parseEnumFilter(params.get(name), values);
    if (picked) conditions.push(inJson(column, picked));
  }
  for (const [name, column] of Object.entries(source.textIdFilters)) {
    const ids = parseTextIdFilter(params.get(name));
    if (ids) conditions.push(inJson(column, ids));
  }
  for (const [name, column] of Object.entries(source.textFilters ?? {})) {
    const value = params.get(name)?.trim();
    if (value) conditions.push(contains(column, value));
  }
  const { from, to } = parseDateRange(params);
  if (from) conditions.push(sql`${source.dateColumn} >= ${from}`);
  if (to) conditions.push(sql`${source.dateColumn} <= ${to}`);
  return conditions;
}

/** Nulls last in both directions, then the id tie-break so pages never repeat or skip rows. */
function orderBy<TRaw, TRow>(source: ListSource<TRaw, TRow>, rules: readonly SortRule[]) {
  const order = rules.flatMap(({ col, ascending }) => {
    if (!Object.hasOwn(source.sortColumns, col)) return [];
    const column = source.sortColumns[col];
    return [sql`${column} IS NULL`, ascending ? sql`${column} ASC` : sql`${column} DESC`];
  });
  return rules.some((rule) => source.sortColumns[rule.col] === source.idColumn)
    ? order
    : [...order, sql`${source.idColumn} DESC`];
}

/**
 * Runs a list read for `factoryId`, which must come from the verified session. `all` returns
 * every matching row (one query); otherwise one page plus the total (two queries). A page past
 * the end is an empty page with the real total.
 */
export async function runList<TRaw, TRow>(
  db: ListDb,
  source: ListSource<TRaw, TRow>,
  searchParams: URLSearchParams,
  factoryId: number,
  { all = false }: { all?: boolean } = {},
): Promise<ListResult<TRow>> {
  const term = normalizeSearch(searchParams.get("search"));
  assertSourceShape(db, source, term);
  // The search goes first so its term is the statement's first bound parameter (?1).
  const where = and(
    term === null ? undefined : searchCondition(source, term, factoryId),
    source.scope(factoryId),
    ...facetConditions(source, searchParams),
  );
  const sortRules = parseSorting(searchParams, source.sortColumns, source.defaultSort);
  const rows = source
    .rows(db)
    .where(where)
    .orderBy(...orderBy(source, all && sortRules.length === 0 ? [source.defaultSort] : sortRules));

  // Built for the check even under `all`, where it is never run.
  const counted = source.count(db).where(where);
  assertTermSlot(term, [rows, counted]);

  if (all) {
    const data = (await rows.all()).map(source.toRow);
    return { data, total_count: data.length, page: 1, page_size: data.length, total_pages: 1 };
  }

  const { page, page_size, offset } = parsePagination(searchParams);
  const [raw, totals] = await Promise.all([
    rows.limit(page_size).offset(offset).all(),
    counted.all(),
  ]);
  const total_count = totals[0]?.n ?? 0;
  return {
    data: raw.map(source.toRow),
    total_count,
    page,
    page_size,
    total_pages: Math.max(1, Math.ceil(total_count / page_size)),
  };
}
