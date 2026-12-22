// @vitest-environment jsdom
import { beforeEach, expect, test } from "vitest";
import { getDefaultTableState } from "@/lib/table/defaults";
import { useDataTableStore } from "@/stores/data-table";
import { resetDataTableStore, TABLE_ID } from "./helpers/data-table.ts";

const store = () => useDataTableStore.getState();
const table = () => store().tables[TABLE_ID];

beforeEach(() => {
  resetDataTableStore();
  store().setTableFilter(TABLE_ID, "actor_id", "5,9");
  store().setTablePagination(TABLE_ID, (prev) => ({ ...prev, pageIndex: 3 }));
});

test("choosing a filter goes back to the first page", () => {
  store().setTableFilter(TABLE_ID, "actor_id", "5");
  expect(table()?.pagination.pageIndex).toBe(0);
});

test("dropping removed ids from a saved filter keeps the page", () => {
  store().setTableFilter(TABLE_ID, "actor_id", "5", { keepPage: true });
  expect(table()?.filters).toEqual({ actor_id: "5" });
  expect(table()?.pagination.pageIndex).toBe(3);

  store().setTableFilter(TABLE_ID, "actor_id", "all", { keepPage: true });
  expect(table()?.filters).toEqual({});
  expect(table()?.pagination.pageIndex).toBe(3);
});

test("changing one table leaves the defaults and other tables alone", () => {
  const before = structuredClone(getDefaultTableState("other_table"));
  store().setTableFilter("other_table", "center_id", "2");
  store().setTablePagination("other_table", (prev) => ({ ...prev, pageIndex: 4 }));
  store().setTableSorting("other_table", [{ id: "name", desc: false }]);

  expect(getDefaultTableState("other_table")).toEqual(before);
  expect(getDefaultTableState("third_table")).toEqual(before);
  expect(table()?.filters).toEqual({ actor_id: "5,9" });
  expect(table()?.pagination.pageIndex).toBe(3);
});

test("a change that changes nothing keeps the same state", () => {
  store().setTablePagination(TABLE_ID, (prev) => ({ ...prev, pageIndex: 0 }));
  const tables = store().tables;
  store().setTableFilter(TABLE_ID, "actor_id", "5,9");
  expect(store().tables).toBe(tables);
});

test("clearing filters keeps the search text", () => {
  store().setTableSearch(TABLE_ID, "MH12");
  store().setTableDateRange(TABLE_ID, {
    from: "2026-01-01T00:00:00.000Z",
    to: "2026-01-31T00:00:00.000Z",
  });
  store().resetTableFilters(TABLE_ID);

  expect(table()?.search).toBe("MH12");
  expect(table()?.filters).toEqual({});
  expect(table()?.dateRange).toBeUndefined();
  expect(table()?.pagination.pageIndex).toBe(0);
});
