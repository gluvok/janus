import { expect, test } from "vitest";
import { applyDateRange } from "../lib/api/query/date-range.ts";
import { parseIdFilter } from "../lib/api/query/filters.ts";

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

function recordingQuery() {
  const calls: [string, string, string][] = [];
  const query = {
    calls,
    gte: (col: string, val: string) => (calls.push(["gte", col, val]), query),
    lte: (col: string, val: string) => (calls.push(["lte", col, val]), query),
  };
  return query;
}

test("a date-only `to` keeps every moment of that day, down to its last microsecond", () => {
  const query = recordingQuery();
  applyDateRange(query, new URLSearchParams({ to: "2026-12-14" }));
  expect(query.calls).toEqual([["lte", "created_at", "2026-12-14T23:59:59.999999Z"]]);
});

test("a date-only `to` at a year's end stays on that day down to its last microsecond", () => {
  const query = recordingQuery();
  applyDateRange(query, new URLSearchParams({ to: "2026-12-31" }));
  expect(query.calls).toEqual([["lte", "created_at", "2026-12-31T23:59:59.999999Z"]]);
});

test("exact timestamps bound the range inclusively, and junk is ignored", () => {
  const query = recordingQuery();
  applyDateRange(
    query,
    new URLSearchParams({ from: "2026-12-14T05:30:00Z", to: "2026-12-14T06:00:00.250Z" }),
  );
  expect(query.calls).toEqual([
    ["gte", "created_at", "2026-12-14T05:30:00.000Z"],
    ["lte", "created_at", "2026-12-14T06:00:00.250Z"],
  ]);

  const junk = recordingQuery();
  applyDateRange(junk, new URLSearchParams({ from: "soon", to: "later" }));
  expect(junk.calls).toEqual([]);
});

test("a table can filter on another time column", () => {
  const query = recordingQuery();
  applyDateRange(query, new URLSearchParams({ from: "2026-12-14T05:30:00Z" }), "out_time");
  expect(query.calls).toEqual([["gte", "out_time", "2026-12-14T05:30:00.000Z"]]);
});
