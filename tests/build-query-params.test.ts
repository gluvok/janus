import { expect, test } from "vitest";
import { buildQueryParams } from "../hooks/data-table/build-query-params.ts";

const base = {
  pagination: { pageIndex: 0, pageSize: 15 },
  sorting: [],
  search: "",
  from: undefined,
  to: undefined,
  filters: {},
};

test("pages count from 1 and an empty sort asks for none", () => {
  expect(buildQueryParams({ ...base, pagination: { pageIndex: 2, pageSize: 50 } })).toEqual({
    page: 3,
    page_size: 50,
    sort: "none",
  });
});

test("sorts join in order, with their direction", () => {
  const params = buildQueryParams({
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
    buildQueryParams({
      ...base,
      search: "MH12",
      from: "2026-11-01T00:00:00.000Z",
      to: "2026-11-30T23:59:59.999Z",
      filters: { type: "in", center_id: "3" },
    }),
  ).toEqual({
    page: 1,
    page_size: 15,
    sort: "none",
    search: "MH12",
    from: "2026-11-01T00:00:00.000Z",
    to: "2026-11-30T23:59:59.999Z",
    type: "in",
    center_id: "3",
  });
});
