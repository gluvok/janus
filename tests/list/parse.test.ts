import fc from "fast-check";
import { describe, expect, test } from "vitest";

import {
  normalizeSearch,
  paginationQuerySchema,
  parseDateRange,
  parseEnumFilter,
  parseIdFilter,
  parsePagination,
  parseSorting,
  parseTextIdFilter,
  wantsAll,
} from "@/server/list/parse";

const params = (query: string) => new URLSearchParams(query);
const ALLOWED = { id: 1, created_at: 1, weight: 1 } as const;
const DEFAULT = { col: "created_at", ascending: false };

describe("pagination (MIG tests/validation/query-params.test.ts)", () => {
  test("bad values fall back to page 1 and 15 rows", () => {
    expect(paginationQuerySchema.parse({ page: "invalid", page_size: "999" })).toEqual({
      page: 1,
      page_size: 15,
    });
    expect(paginationQuerySchema.parse({ page: "3", page_size: "25" })).toEqual({
      page: 3,
      page_size: 25,
    });
  });

  test("bounds: page >= 1, page_size 1..100, offset from page", () => {
    expect(parsePagination(params("page=0&page_size=0"))).toEqual({
      page: 1,
      page_size: 15,
      offset: 0,
    });
    expect(parsePagination(params("page=4&page_size=100"))).toEqual({
      page: 4,
      page_size: 100,
      offset: 300,
    });
    expect(parsePagination(params("page_size=101")).page_size).toBe(15);
    expect(parsePagination(params("page=1.5")).page).toBe(1);
  });

  test("all=true only when exactly true", () => {
    expect(wantsAll(params("all=true"))).toBe(true);
    expect(wantsAll(params("all=1"))).toBe(false);
  });
});

describe("sorting", () => {
  test("multi-sort keeps allowed columns in order, first mention wins", () => {
    expect(
      parseSorting(params("sort=weight.desc,bogus.asc,id:asc,weight.asc"), ALLOWED, DEFAULT),
    ).toEqual([
      { col: "weight", ascending: false },
      { col: "id", ascending: true },
    ]);
  });

  test("none gives no rules; nothing usable gives the default", () => {
    expect(parseSorting(params("sort=none"), ALLOWED, DEFAULT)).toEqual([]);
    expect(parseSorting(params(""), ALLOWED, DEFAULT)).toEqual([DEFAULT]);
    expect(parseSorting(params("sort=bogus"), ALLOWED, DEFAULT)).toEqual([DEFAULT]);
  });

  test("inherited keys are never columns", () => {
    for (const key of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
      expect(parseSorting(params(`sort=${key}.asc`), ALLOWED, DEFAULT)).toEqual([DEFAULT]);
    }
  });
});

describe("id facet (MIG tests/api-query.test.ts)", () => {
  test("no id filter is sent as null, so the query stays unfiltered", () => {
    for (const value of [null, "", "  ", "all"]) expect(parseIdFilter(value)).toBeNull();
  });

  test("usable ids are kept and junk between them is dropped", () => {
    expect(parseIdFilter("3")).toEqual([3]);
    expect(parseIdFilter(" 3, 7 ,abc,-1,0,3")).toEqual([3, 7]);
  });

  test("a filter with no usable id matches nothing instead of everything", () => {
    expect(parseIdFilter("abc")).toEqual([]);
    expect(parseIdFilter("3,99999999999")).toEqual([]);
    expect(parseIdFilter("1.5")).toEqual([]);
    expect(parseIdFilter(Array.from({ length: 101 }, (_, i) => i + 1).join(","))).toEqual([]);
  });
});

describe("enum and text-id facets", () => {
  test("enum keeps allowed values only; none allowed means no filter", () => {
    expect(parseEnumFilter("in, void,bogus,in", ["in", "out", "void"])).toEqual(["in", "void"]);
    expect(parseEnumFilter("bogus", ["in", "out"])).toBeNull();
    expect(parseEnumFilter("constructor", ["in"])).toBeNull();
  });

  test("text ids: null when not sent, [] when unusable", () => {
    expect(parseTextIdFilter(null)).toBeNull();
    expect(parseTextIdFilter(" admin-1 ,manager-1,admin-1")).toEqual(["admin-1", "manager-1"]);
    expect(parseTextIdFilter(",,")).toEqual([]);
    expect(parseTextIdFilter("x".repeat(65))).toEqual([]);
  });
});

describe("date range", () => {
  test("a date-only to is the end of that UTC day; ISO bounds are kept", () => {
    expect(parseDateRange(params("from=2026-12-01T05:00:00.000Z&to=2026-12-14"))).toEqual({
      from: "2026-12-01T05:00:00.000Z",
      to: "2026-12-14T23:59:59.999Z",
    });
    expect(parseDateRange(params("to=2026-12-14T10:00:00.000Z"))).toEqual({
      to: "2026-12-14T10:00:00.000Z",
    });
  });

  test("unparsable bounds are dropped", () => {
    expect(parseDateRange(params("from=nope&to=2026-13-45"))).toEqual({});
  });
});

describe("search normaliser (MIG sanitizer, no LIKE escaping)", () => {
  test("trims, keeps wildcards and quotes, blanks control characters", () => {
    expect(normalizeSearch("  MH12AB1028 ")).toBe("MH12AB1028");
    expect(normalizeSearch("100%_test'\"")).toBe("100%_test'\"");
    expect(normalizeSearch("a\nb\0c")).toBe("a b c");
    expect(normalizeSearch(" \t ")).toBeNull();
    expect(normalizeSearch(null)).toBeNull();
  });

  test("caps at 100 characters, counted as code points", () => {
    expect(normalizeSearch("x".repeat(150))).toBe("x".repeat(100));
    expect(Array.from(normalizeSearch("😀".repeat(120)) ?? "")).toHaveLength(100);
  });
});

test("property: any query string parses without throwing, inside the allowlist and caps", () => {
  const key = fc.constantFrom(
    "page",
    "pageSize",
    "sort",
    "search",
    "from",
    "to",
    "id",
    "__proto__",
    "constructor",
  );
  const value = fc.oneof(
    fc.string(),
    fc.stringMatching(/^[a-z_]{0,12}(\.(asc|desc))?(,[a-z_]{0,12}(:asc|:desc)?){0,4}$/),
    fc.stringMatching(/^-?\d{0,12}(,\d{0,12}){0,5}$/),
  );
  fc.assert(
    fc.property(fc.array(fc.tuple(key, value), { maxLength: 8 }), (pairs) => {
      const search = new URLSearchParams(pairs);
      const rules = parseSorting(search, ALLOWED, DEFAULT);
      for (const rule of rules) expect(Object.hasOwn(ALLOWED, rule.col)).toBe(true);
      const { page, page_size } = parsePagination(search);
      expect(page).toBeGreaterThanOrEqual(1);
      expect(page_size).toBeGreaterThanOrEqual(1);
      expect(page_size).toBeLessThanOrEqual(100);
      expect(Array.from(normalizeSearch(search.get("search")) ?? "").length).toBeLessThanOrEqual(
        100,
      );
      expect((parseIdFilter(search.get("id")) ?? []).length).toBeLessThanOrEqual(100);
      parseDateRange(search);
    }),
    { numRuns: 500 },
  );
});
