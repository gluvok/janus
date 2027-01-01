import "server-only";
import { NO_PLATE_DETECTED } from "@/lib/schemas/entries";
import { normalizeVehicleNumber } from "@/lib/validation/helpers";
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
  /** Plates are stored without spaces or dashes, and an unread one as NO_PLATE_DETECTED; both are also found as people type them. */
  plateColumns?: readonly string[];
  relationSearch?: readonly RelationSearch[];
}

/** Ids matched by name for each relation column, from {@link resolveRelationIds}. */
export type RelationIds = Readonly<Record<string, readonly number[]>>;

const MAX_INT4 = 2_147_483_647;
const INTEGER_SEARCH_REGEX = /^\d+$/;
export const NUMERIC_SEARCH_REGEX = /^-?\d+(\.\d+)?$/;
/** A number with commas, as weights are shown: 12,500 or 1,25,000. */
const GROUPED_NUMBER_REGEX = /^\d{1,3}(,\d{2,3})+(\.\d+)?$/;

/**
 * Escapes search text for a LIKE pattern, so it matches itself. PostgREST turns every `*` into
 * `%`, so a `*` becomes `_`, any one character.
 */
export function escapeLike(text: string): string {
  return text
    .replace(/[\r\n\t\0]/g, " ")
    .trim()
    .replace(/[\\%_]/g, "\\$&")
    .replaceAll("*", "_");
}

/**
 * An `.or()` condition: `column` contains `text`. The value is quoted, which keeps commas and
 * brackets in it from being read as part of the filter.
 */
export function containsCondition(column: string, text: string): string {
  const pattern = `%${escapeLike(text)}%`.replace(/[\\"]/g, "\\$&");
  return `${column}.ilike."${pattern}"`;
}

/**
 * Matches `search` against the text, integer, numeric and enum columns given: text columns by
 * substring, relation columns by the ids their names resolved to, numbers only when the search
 * is one (or is written as the app shows it: #37, 12,500), and enums by any value containing it.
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
  if (!escapeLike(rawSearch)) return query;

  const conditions = searchColumns.map((col) => containsCondition(col, rawSearch));

  const plate = normalizeVehicleNumber(rawSearch);
  if (plate && plate !== rawSearch.toUpperCase()) {
    for (const col of plateColumns) conditions.push(containsCondition(col, plate));
  }

  for (const [col, ids] of Object.entries(relationIds)) {
    if (ids.length > 0) conditions.push(`${col}.in.(${ids.join(",")})`);
  }

  const numberText = GROUPED_NUMBER_REGEX.test(rawSearch)
    ? rawSearch.replaceAll(",", "")
    : rawSearch;
  const integerText = numberText.replace(/^#/, "");
  if (INTEGER_SEARCH_REGEX.test(integerText) && Number(integerText) <= MAX_INT4) {
    for (const col of integerColumns) {
      conditions.push(`${col}.eq.${Number(integerText)}`);
    }
  }

  if (NUMERIC_SEARCH_REGEX.test(numberText)) {
    const num = Number(numberText);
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
    NO_PLATE_DETECTED.includes(rawSearch.toUpperCase().replace(/\s+/g, "_"))
  ) {
    for (const col of plateColumns) {
      conditions.push(`${col}.eq.${NO_PLATE_DETECTED}`);
    }
  }

  return query.or(conditions.join(","));
}
