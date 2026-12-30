// Query-string parsers for list reads, ported from the migration (lib/api/query/{pagination,
// sorting,filters,search}.ts). Every parser takes untrusted input and never throws: anything
// unusable falls back to the default, or to "matches nothing" for a filter that was sent.
import * as z from "zod";

export const DEFAULT_PAGE_SIZE = 15;
export const MAX_PAGE_SIZE = 100;
/** Longest search term kept, in characters. */
export const SEARCH_MAX_LENGTH = 100;
/** Most values one facet may list; a longer list is refused (matches nothing). */
export const MAX_FACET_VALUES = 100;
/** Longest text id (Better Auth user id) a text-id facet accepts. */
const MAX_TEXT_ID_LENGTH = 64;

export interface Pagination {
  page: number;
  page_size: number;
  offset: number;
}

export const MAX_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / MAX_PAGE_SIZE);

export const paginationQuerySchema = z.object({
  // Capped so the row offset stays a safe integer.
  page: z.coerce.number().int().min(1).max(MAX_PAGE).catch(1),
  page_size: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).catch(DEFAULT_PAGE_SIZE),
});

/** A page below 1 or a page_size outside [1, 100] falls back to page 1 / 15 rows. */
export function parsePagination(searchParams: URLSearchParams): Pagination {
  const { page, page_size } = paginationQuerySchema.parse({
    page: searchParams.get("page") ?? undefined,
    page_size: searchParams.get("page_size") ?? undefined,
  });
  return { page, page_size, offset: (page - 1) * page_size };
}

/** `all=true` asks for every matching row instead of one page. */
export const wantsAll = (searchParams: URLSearchParams) => searchParams.get("all") === "true";

export interface SortRule {
  col: string;
  ascending: boolean;
}

/**
 * "col.asc,col.desc" (or "col:desc") against the allowed columns, first mention wins. `none`
 * gives no rules; nothing usable gives the default. Lookups use Object.hasOwn, so inherited
 * keys like `__proto__` or `constructor` are never columns.
 */
export function parseSorting(
  searchParams: URLSearchParams,
  allowed: Readonly<Record<string, unknown>>,
  defaultSort: SortRule,
): SortRule[] {
  const requested = searchParams.get("sort")?.trim();
  if (requested === "none") return [];
  const rules: SortRule[] = [];
  for (const part of requested?.split(",") ?? []) {
    const [name, dir] = part.split(/[.:]/);
    const col = name?.trim() ?? "";
    if (!Object.hasOwn(allowed, col) || rules.some((rule) => rule.col === col)) continue;
    rules.push({ col, ascending: dir?.trim().toLowerCase() !== "desc" });
  }
  return rules.length > 0 ? rules : [defaultSort];
}

/** Comma list of a facet param: null when not sent (or `all`), else the trimmed parts. */
function facetParts(value: string | null): string[] | null {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === "all") return null;
  return trimmed.split(",").map((part) => part.trim());
}

const idListSchema = z.array(z.int32().positive()).max(MAX_FACET_VALUES);

/**
 * Ids an id facet asks for: null when none was sent, and an empty list, which matches no row,
 * when one was sent but holds no usable id or any id past int32 (refused, never widened).
 */
export function parseIdFilter(value: string | null): number[] | null {
  const parts = facetParts(value);
  if (parts === null) return null;
  const numbers = parts.map(Number).filter((n) => !Number.isNaN(n) && n > 0);
  const parsed = idListSchema.safeParse([...new Set(numbers)]);
  return parsed.success ? parsed.data : [];
}

/** Allowed enum values a facet asks for; null (no filter) when none of them is allowed. */
export function parseEnumFilter(value: string | null, allowed: readonly string[]): string[] | null {
  const values = [...new Set(facetParts(value)?.filter((part) => allowed.includes(part)))];
  return values.length > 0 ? values : null;
}

const textIdListSchema = z
  .array(z.string().min(1).max(MAX_TEXT_ID_LENGTH))
  .min(1)
  .max(MAX_FACET_VALUES);

/** Text ids (user ids) a facet asks for: null when none was sent, [] when unusable. */
export function parseTextIdFilter(value: string | null): string[] | null {
  const parts = facetParts(value);
  if (parts === null) return null;
  const parsed = textIdListSchema.safeParse([...new Set(parts.filter(Boolean))]);
  return parsed.success ? parsed.data : [];
}

const dateSchema = z.string().trim().min(1).pipe(z.coerce.date());
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** Last millisecond of a UTC day, so a date-only `to` includes that whole day. */
const END_OF_DAY_MS = 24 * 60 * 60 * 1000 - 1;

/** `from`/`to` as ISO bounds on created_at; unparsable bounds are dropped. */
export function parseDateRange(searchParams: URLSearchParams): { from?: string; to?: string } {
  const from = dateSchema.safeParse(searchParams.get("from") ?? "");
  const toParam = searchParams.get("to")?.trim() ?? "";
  const to = dateSchema.safeParse(toParam);
  return {
    ...(from.success && { from: from.data.toISOString() }),
    ...(to.success && {
      to: new Date(to.data.getTime() + (DATE_ONLY.test(toParam) ? END_OF_DAY_MS : 0)).toISOString(),
    }),
  };
}

/**
 * The search term: control characters become spaces, then trimmed and cut to 100 characters
 * (code points). Null when nothing is left. It is only ever bound as a parameter and matched
 * with instr(), so LIKE wildcards and quotes need no escaping.
 */
export function normalizeSearch(value: string | null): string | null {
  // oxlint-disable-next-line no-control-regex -- control characters are exactly what is stripped
  const cleaned = (value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  const term = Array.from(cleaned).slice(0, SEARCH_MAX_LENGTH).join("").trim();
  return term || null;
}
