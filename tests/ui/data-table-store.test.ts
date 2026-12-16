// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import fc from "fast-check";
import { beforeEach, expect, test } from "vitest";

import { getDefaultTableState, type TableItemState } from "@/lib/table/strategy";
import { useDataTableStore } from "@/stores/data-table";
import { mergePersistedTables } from "@/stores/data-table/merge-persisted";
import { useTableHydrated } from "@/stores/data-table/use-table-hydrated";

const TABLE_ID = "test_table";
const OTHER_ID = "other_table";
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

const actions = {
  search: (id: string) => store().setTableSearch(id, "plate"),
  filter: (id: string) => store().setTableFilter(id, "center_id", "4"),
  dateRange: (id: string) => store().setTableDateRange(id, { from: "2026-12-01" }),
  sorting: (id: string) => store().setTableSorting(id, [{ id: "name", desc: false }]),
  removeSort: (id: string) => store().removeTableSort(id, "id"),
  resetSorting: (id: string) => store().resetTableSorting(id),
  pagination: (id: string) => store().setTablePagination(id, { pageIndex: 2, pageSize: 50 }),
  visibility: (id: string) => store().setTableColumnVisibility(id, { name: false }),
  resetFilters: (id: string) => store().resetTableFilters(id),
} as const;

test("every action returns a new tables object and leaves other tables untouched", () => {
  const names = Object.keys(actions) as (keyof typeof actions)[];
  fc.assert(
    fc.property(fc.constantFrom(...names), fc.constantFrom(TABLE_ID, "fresh_table"), (name, id) => {
      useDataTableStore.setState({ tables: {} });
      store().setTableSearch(OTHER_ID, "kept");
      const before = store().tables;
      const otherBefore = before[OTHER_ID];

      actions[name](id);

      const after = store().tables;
      expect(after).not.toBe(before);
      expect(after[OTHER_ID]).toBe(otherBefore);
      expect(before[id]).toBeUndefined();
      expect(after[id]).toBeDefined();
    }),
  );
});

test("the first change to a table starts from that table's defaults", () => {
  store().setTableSearch("centers", "north");

  expect(store().tables.centers).toEqual({
    ...getDefaultTableState("centers"),
    search: "north",
  });
});

test("saved state is restored over the defaults, so a newer setting keeps its default", () => {
  const merged = mergePersistedTables(
    { tables: { automatic_entries: { search: "ab", pagination: { pageIndex: 4 } } } },
    { tables: {} as Record<string, TableItemState> },
  );

  expect(merged.tables.automatic_entries).toMatchObject({
    search: "ab",
    pagination: { pageIndex: 4, pageSize: 15 },
    columnVisibility: { center_id: false, created_at: false, updated_at: false },
    filters: {},
  });
});

test("state saved by an earlier visit is loaded when the store is created", async () => {
  localStorage.setItem(
    "mesto_tables_state",
    JSON.stringify({ state: { tables: { users: { search: "asha" } } }, version: 0 }),
  );

  await useDataTableStore.persist.rehydrate();

  expect(store().tables.users?.search).toBe("asha");
  expect(store().tables.users?.sorting).toEqual([{ id: "id", desc: true }]);
});

test("the table is hydrated on the first render, because pages never render on the server", () => {
  const { result } = renderHook(() => useTableHydrated());

  expect(result.current).toBe(true);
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
