import { expect, test } from "vitest";
import { readTableQueryState, toTableApiParams } from "../lib/table/url-state.ts";

const base = {
  pagination: { pageIndex: 0, pageSize: 15 },
  sorting: [],
  search: "",
  dateRange: undefined,
  filters: {},
};

test("pages count from 1 and an empty sort asks for none", () => {
  expect(toTableApiParams({ ...base, pagination: { pageIndex: 2, pageSize: 50 } })).toEqual({
    page: 3,
    pageSize: 50,
    sort: "none",
  });
});

test("sorts join in order, with their direction", () => {
  const params = toTableApiParams({
    ...base,
    sorting: [
      { id: "created_at", desc: true },
      { id: "vehicle_number", desc: false },
    ],
  });
  expect(params.sort).toBe("created_at.desc,vehicle_number.asc");
});

test("search, dates and filters are sent only when set", () => {
  expect(
    toTableApiParams({
      ...base,
      search: "MH12",
      dateRange: { from: "2026-11-01T00:00:00.000Z", to: "2026-11-30T23:59:59.999Z" },
      filters: { type: "in", center_id: "3" },
    }),
  ).toEqual({
    page: 1,
    pageSize: 15,
    sort: "none",
    search: "MH12",
    from: "2026-11-01T00:00:00.000Z",
    to: "2026-11-30T23:59:59.999Z",
    type: "in",
    center_id: "3",
  });
});

test("an empty URL is the table's default state", () => {
  expect(readTableQueryState(new URLSearchParams(), "automatic_entries")).toEqual({
    search: "",
    dateRange: undefined,
    sorting: [{ id: "created_at", desc: true }],
    pagination: { pageIndex: 0, pageSize: 15 },
    filters: {},
  });
});

test("a URL reads back into the state that wrote it, and the API params round-trip", () => {
  const url = new URLSearchParams(
    "mode=manual&page=3&pageSize=50&sort=net.asc,id.desc&search=MH12&from=a&to=b&type=in",
  );
  const state = readTableQueryState(url, "manual_weighments");
  expect(state).toEqual({
    search: "MH12",
    dateRange: { from: "a", to: "b" },
    sorting: [
      { id: "net", desc: false },
      { id: "id", desc: true },
    ],
    pagination: { pageIndex: 2, pageSize: 50 },
    filters: { type: "in" },
  });
  // `mode` is the page's, not a filter.
  expect(toTableApiParams(state)).not.toHaveProperty("mode");
});

test("junk in the URL falls back to defaults instead of breaking the table", () => {
  const state = readTableQueryState(new URLSearchParams("page=0&pageSize=x&sort=bad"), "users");
  expect(state.pagination).toEqual({ pageIndex: 0, pageSize: 15 });
  expect(state.sorting).toEqual([{ id: "id", desc: true }]);
  expect(readTableQueryState(new URLSearchParams("sort=none"), "users").sorting).toEqual([]);
});
