import fc from "fast-check";
import { expect, test } from "vitest";
import { buildQueryParams } from "../../src/hooks/data-table/build-query-params.ts";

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
    page: "3",
    page_size: "50",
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
    page: "1",
    page_size: "15",
    sort: "none",
    search: "MH12",
    from: "2026-11-01T00:00:00.000Z",
    to: "2026-11-30T23:59:59.999Z",
    type: "in",
    center_id: "3",
  });
});

test("every value is a string and no key is sent for an empty filter or 'all'", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 500 }),
      fc.constantFrom(15, 25, 50, 100),
      fc.dictionary(
        fc
          .stringMatching(/^[a-z_]{1,12}$/)
          .filter((key) => !["page", "page_size", "sort", "search", "from", "to"].includes(key)),
        fc.oneof(
          fc.constant("all"),
          fc.constant(""),
          fc.stringMatching(/^[a-z0-9,]{1,8}$/).filter((v) => v !== "all"),
        ),
      ),
      (pageIndex, pageSize, filters) => {
        const params = buildQueryParams({ ...base, pagination: { pageIndex, pageSize }, filters });

        expect(Object.values(params).every((value) => typeof value === "string")).toBe(true);
        for (const [key, value] of Object.entries(filters)) {
          expect(Object.hasOwn(params, key)).toBe(value !== "all" && value !== "");
        }
      },
    ),
  );
});
