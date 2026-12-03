import { expect, test, vi } from "vitest";
import { parseIdFilter } from "../lib/api/query/filters.ts";

vi.mock("@/lib/supabase", () => ({ supabase: {} }));

test("no id filter is sent as null, so the query stays unfiltered", () => {
  for (const param of [null, undefined, "", "  ", "all"]) {
    expect(parseIdFilter(param)).toBeNull();
  }
});

test("usable ids are kept and junk between them is dropped", () => {
  expect(parseIdFilter("3")).toEqual([3]);
  expect(parseIdFilter(" 3, 7 ,abc,-1,0")).toEqual([3, 7]);
});

test("a filter with no usable id matches nothing instead of everything", () => {
  expect(parseIdFilter("abc")).toEqual([]);
  // Past int32: the whole filter is refused, not silently widened to every row.
  expect(parseIdFilter("3,99999999999")).toEqual([]);
  expect(parseIdFilter("1.5")).toEqual([]);
});
