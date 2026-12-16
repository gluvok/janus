// @vitest-environment jsdom
import { beforeEach, expect, test } from "vitest";

import { tableActions } from "@/hooks/data-table/table-actions";
import { useDataTableStore } from "@/stores/data-table";

const ID = "actions_table";
const OTHER = "other_table";
const actions = tableActions(ID);
const table = (id = ID) => useDataTableStore.getState().tables[id];

beforeEach(() => {
  localStorage.clear();
  useDataTableStore.setState({ tables: {} });
});

test("search, filter and a filter's keepPage option reach this table only", () => {
  actions.setPagination({ pageIndex: 4, pageSize: 25 });
  actions.setFilter("center_id", "9", { keepPage: true });
  expect(table()?.filters).toEqual({ center_id: "9" });
  expect(table()?.pagination.pageIndex).toBe(4);

  actions.setSearch("MH12");
  expect(table()?.search).toBe("MH12");
  expect(table()?.pagination.pageIndex).toBe(0);
  expect(table(OTHER)).toBeUndefined();
});

test("a date range is saved as ISO strings and can be cleared", () => {
  const from = new Date("2026-12-01T00:00:00.000Z");
  const to = new Date("2026-12-05T00:00:00.000Z");

  actions.setDateRange({ from, to });
  expect(table()?.dateRange).toEqual({
    from: "2026-12-01T00:00:00.000Z",
    to: "2026-12-05T00:00:00.000Z",
  });

  actions.setDateRange({ from });
  expect(table()?.dateRange).toEqual({ from: "2026-12-01T00:00:00.000Z", to: undefined });

  actions.setDateRange(undefined);
  expect(table()?.dateRange).toBeUndefined();
});

test("sorting can be set, one column removed and the rest reset", () => {
  actions.setSorting([
    { id: "weight", desc: true },
    { id: "plate", desc: false },
  ]);
  expect(table()?.sorting).toEqual([
    { id: "weight", desc: true },
    { id: "plate", desc: false },
  ]);

  actions.removeSort("weight");
  expect(table()?.sorting).toEqual([{ id: "plate", desc: false }]);

  actions.resetSorting();
  expect(table()?.sorting).toEqual([]);
});

test("pagination and column visibility accept an updater from the table", () => {
  actions.setPagination((prev) => ({ ...prev, pageIndex: 2 }));
  expect(table()?.pagination.pageIndex).toBe(2);

  actions.setColumnVisibility({ plate: false });
  actions.setColumnVisibility((prev) => ({ ...prev, weight: false }));
  expect(table()?.columnVisibility).toEqual({ plate: false, weight: false });
});

test("resetting all filters clears search, filters and dates and returns to page one", () => {
  actions.setPagination({ pageIndex: 3, pageSize: 25 });
  actions.setFilter("center_id", "9", { keepPage: true });
  actions.setSearch("x");
  actions.setDateRange({ from: new Date("2026-12-01T00:00:00.000Z") });
  actions.setPagination({ pageIndex: 3, pageSize: 25 });

  actions.resetAllFilters();

  expect(table()).toMatchObject({ search: "", filters: {}, dateRange: undefined });
  expect(table()?.pagination.pageIndex).toBe(0);
});
