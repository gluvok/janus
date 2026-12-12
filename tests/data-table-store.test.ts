// @vitest-environment jsdom
import { beforeEach, expect, test } from "vitest";
import { useDataTableStore } from "@/stores/data-table";

const TABLE_ID = "test_table";
const store = () => useDataTableStore.getState();
const table = () => store().tables[TABLE_ID];

beforeEach(() => {
  localStorage.clear();
  useDataTableStore.setState({ tables: {} });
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
