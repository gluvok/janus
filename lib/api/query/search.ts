import "server-only";
import { NO_PLATE_DETECTED } from "@/lib/schemas/entries";
import type { TableQuery } from "./filters";

export interface EnumColumnConfig {
  column: string;
  values: readonly string[];
}

/** An id column matched by the names of the centers or users it points to. */
export interface RelationSearch {
  idColumn: string;
  source: "centers" | "users";
}

export interface SearchColumns {
  searchColumns: readonly string[];
  integerColumns?: readonly string[];
  numericColumns?: readonly string[];
  enumColumns?: readonly EnumColumnConfig[];
  /** Plate columns that can hold an unread plate, which can be searched with spaces for its underscores. */
  plateColumns?: readonly string[];
  relationSearch?: readonly RelationSearch[];
}

/** Ids matched by name for each relation column, from {@link resolveRelationIds}. */
export type RelationIds = Readonly<Record<string, readonly number[]>>;

const MAX_INT4 = 2_147_483_647;
export const INTEGER_SEARCH_REGEX = /^\d+$/;
export const NUMERIC_SEARCH_REGEX = /^-?\d+(\.\d+)?$/;

/**
 * Sanitizes raw search text before interpolating into PostgREST `.or()` filter strings.
 * Strips PostgREST filter delimiters and escapes SQL LIKE wildcards.
 */
export function sanitizePostgrestSearch(rawSearch: string): string {
  return rawSearch
    .replace(/[,()\\"*]/g, "")
    .replace(/[\r\n\t\0]/g, " ")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .trim();
}

/**
 * Matches `search` against the text, integer, numeric and enum columns given: text columns by
 * substring, relation columns by the ids their names resolved to, numbers only when the search
 * is one, and enums by any value containing it.
 */
export function applySearch(
  query: TableQuery,
  searchParam: string | null,
  {
    searchColumns,
    integerColumns = [],
    numericColumns = [],
    enumColumns = [],
    plateColumns = [],
    relationIds = {},
  }: SearchColumns & { relationIds?: RelationIds },
): TableQuery {
  const rawSearch = searchParam?.trim() ?? "";
  const search = sanitizePostgrestSearch(rawSearch);
  if (!search) return query;

  const conditions: string[] = [];

  for (const col of searchColumns) {
    conditions.push(`${col}.ilike.%${search}%`);
  }

  for (const [col, ids] of Object.entries(relationIds)) {
    if (ids.length > 0) conditions.push(`${col}.in.(${ids.join(",")})`);
  }

  if (INTEGER_SEARCH_REGEX.test(rawSearch) && Number(rawSearch) <= MAX_INT4) {
    for (const col of integerColumns) {
      conditions.push(`${col}.eq.${Number(rawSearch)}`);
    }
  }

  if (NUMERIC_SEARCH_REGEX.test(rawSearch)) {
    const num = Number(rawSearch);
    if (Number.isFinite(num)) {
      for (const col of numericColumns) {
        conditions.push(`${col}.eq.${num}`);
      }
    }
  }

  const lowerSearch = rawSearch.toLowerCase();
  for (const { column, values } of enumColumns) {
    const matches = values.filter((val) => val.toLowerCase().includes(lowerSearch));
    if (matches.length > 0) {
      conditions.push(`${column}.in.(${matches.join(",")})`);
    }
  }

  if (
    rawSearch.includes(" ") &&
    NO_PLATE_DETECTED.includes(rawSearch.toUpperCase().replaceAll(" ", "_"))
  ) {
    for (const col of plateColumns) {
      conditions.push(`${col}.eq.${NO_PLATE_DETECTED}`);
    }
  }

  return query.or(conditions.join(","));
}
