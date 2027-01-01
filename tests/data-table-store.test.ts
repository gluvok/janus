// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";
import { tableActions } from "@/hooks/data-table/table-actions";
import { getDefaultTableState, type TableItemState } from "@/lib/table/defaults";
import { useDataTableStore } from "@/stores/data-table";
import { mergePersistedTables, sanitizePersistedTables } from "@/stores/data-table/merge-persisted";
import { resetDataTableStore, TABLE_ID } from "./helpers/data-table.ts";

const actions = tableActions(TABLE_ID);
const table = () => useDataTableStore.getState().tables[TABLE_ID];

beforeEach(() => {
  resetDataTableStore();
  actions.setFilter("actor_id", "5,9");
  actions.setPagination((prev) => ({ ...prev, pageIndex: 3 }));
});

test("choosing a filter goes back to the first page", () => {
  actions.setFilter("actor_id", "5");
  expect(table()?.pagination.pageIndex).toBe(0);
});

test("dropping removed ids from a saved filter keeps the page", () => {
  actions.setFilter("actor_id", "5", { keepPage: true });
  expect(table()?.filters).toEqual({ actor_id: "5" });
  expect(table()?.pagination.pageIndex).toBe(3);

  actions.setFilter("actor_id", "all", { keepPage: true });
  expect(table()?.filters).toEqual({});
  expect(table()?.pagination.pageIndex).toBe(3);
});

test("changing one table leaves the defaults and other tables alone", () => {
  const before = structuredClone(getDefaultTableState("users"));
  const users = tableActions("users");
  users.setFilter("role", "admin");
  users.setPagination((prev) => ({ ...prev, pageIndex: 4 }));
  users.setSorting([{ id: "name", desc: false }]);

  expect(getDefaultTableState("users")).toEqual(before);
  expect(table()?.filters).toEqual({ actor_id: "5,9" });
  expect(table()?.pagination.pageIndex).toBe(3);
});

test("a change that changes nothing keeps the same state", () => {
  actions.setPagination((prev) => ({ ...prev, pageIndex: 0 }));
  const { tables } = useDataTableStore.getState();
  actions.setFilter("actor_id", "5,9");
  expect(useDataTableStore.getState().tables).toBe(tables);
});

test("clearing filters keeps the search text", () => {
  actions.setSearch("MH12");
  actions.setDateRange({ from: new Date(2026, 0, 1), to: new Date(2026, 0, 31) });
  actions.resetAllFilters();

  expect(table()?.search).toBe("MH12");
  expect(table()?.filters).toEqual({});
  expect(table()?.dateRange).toBeUndefined();
  expect(table()?.pagination.pageIndex).toBe(0);
});

test("only changing the page, its size or the columns keeps the page", () => {
  actions.setColumnVisibility({ name: false });
  expect(table()?.pagination.pageIndex).toBe(3);

  actions.setSorting([{ id: "name", desc: false }]);
  expect(table()?.pagination.pageIndex).toBe(0);
});

test("a saved range keeps the name of its preset", async () => {
  const day = new Date(2026, 8, 7);
  actions.setDateRange({ from: day, to: day }, "Today");
  await useDataTableStore.persist.rehydrate();
  expect(table()?.dateRange?.preset).toBe("Today");

  actions.setDateRange({ from: day, to: day });
  await useDataTableStore.persist.rehydrate();
  expect(table()?.dateRange).toEqual({ from: day.toISOString(), to: day.toISOString() });
});

test("sanitizePersistedTables strips transient search/pageIndex, unsafe keys, and invalid slices", () => {
  // Parsed from text: in an object literal, __proto__ sets the prototype and is no key at all.
  const saved = JSON.parse(`{
    "tables": {
      "__proto__": { "search": "bad" },
      "constructor": { "search": "bad" },
      "entries": {
        "search": "KA01",
        "pagination": { "pageIndex": 4, "pageSize": 30 },
        "dateRange": { "from": "not-a-date" },
        "sorting": [{ "id": "id", "desc": true }],
        "columnVisibility": {
          "created_at": false, "__proto__": true, "constructor": true, "bad": "yes"
        },
        "filters": { "center_id": "1", "empty": "", "__proto__": "x", "constructor": "x" }
      },
      "users": { "pagination": { "pageSize": 999 } }
    }
  }`);

  const sanitized = sanitizePersistedTables(saved);
  const { entries } = sanitized.tables;
  for (const record of [sanitized.tables, entries.columnVisibility, entries.filters]) {
    expect(Object.hasOwn(record as object, "__proto__")).toBe(false);
    expect(Object.hasOwn(record as object, "constructor")).toBe(false);
  }
  expect(entries).toEqual({
    sorting: [{ id: "id", desc: true }],
    pagination: { pageSize: 30 },
    columnVisibility: { created_at: false },
    filters: { center_id: "1" },
  });
  expect(sanitized.tables.users?.pagination).toBeUndefined();

  const initial: { tables: Record<string, TableItemState> } = { tables: {} };
  const merged = mergePersistedTables(saved, initial);
  expect(merged.tables.entries.search).toBe("");
  expect(merged.tables.entries.pagination).toEqual({ pageIndex: 0, pageSize: 30 });
  expect(merged.tables.users.pagination).toEqual({
    pageIndex: 0,
    pageSize: getDefaultTableState("users").pagination.pageSize,
  });

  const { migrate, merge } = useDataTableStore.persist.getOptions();
  const restored = merge?.(migrate?.(saved, 0), useDataTableStore.getState());
  expect(restored?.tables).toEqual(merged.tables);
  const newer = merge?.(migrate?.(saved, 3), useDataTableStore.getState());
  expect(newer?.tables).toEqual({});

  const partialized = useDataTableStore.persist.getOptions().partialize?.({
    ...useDataTableStore.getState(),
    tables: {
      entries: {
        ...getDefaultTableState("entries"),
        search: "transient",
        pagination: { pageIndex: 3, pageSize: 45 },
      },
    },
  });
  expect(partialized).toEqual({
    tables: {
      entries: {
        dateRange: undefined,
        sorting: getDefaultTableState("entries").sorting,
        pagination: { pageSize: 45 },
        columnVisibility: {},
        filters: {},
      },
    },
  });
});

test("weighments saved in the old default order move to the new one, once", async () => {
  const oldDefault = [{ id: "created_at", desc: true }];
  const chosen = [{ id: "net", desc: false }];
  const reopenWith = async (version: number, sorting: object[]) => {
    const saved = { sorting, pagination: { pageSize: 30 }, columnVisibility: {}, filters: {} };
    const tables = {
      automatic_weighments: saved,
      manual_weighments: { ...saved, sorting: chosen },
      automatic_entries: saved,
    };
    localStorage.setItem("mesto_tables_state", JSON.stringify({ state: { tables }, version }));
    await useDataTableStore.persist.rehydrate();
    return useDataTableStore.getState().tables;
  };

  for (const version of [0, 1]) {
    const tables = await reopenWith(version, oldDefault);
    expect(tables.automatic_weighments.sorting).toEqual([{ id: "out_time", desc: true }]);
    expect(tables.automatic_weighments.pagination.pageSize).toBe(30);
    expect(tables.manual_weighments.sorting).toEqual(chosen);
    expect(tables.automatic_entries.sorting).toEqual(oldDefault);
  }
  // Picked since: it is the user's own choice.
  const tables = await reopenWith(2, oldDefault);
  expect(tables.automatic_weighments.sorting).toEqual(oldDefault);
});

test("a table range saved before presets had a name keeps its dates", () => {
  const dateRange = { from: "2026-09-07T00:00:00.000Z", to: "2026-09-07T23:59:59.999Z" };
  const restore = (saved: object) =>
    mergePersistedTables(
      { tables: { users: { dateRange: saved } } },
      { tables: {} as Record<string, TableItemState> },
    ).tables.users.dateRange;

  expect(restore(dateRange)).toEqual(dateRange);
  // A preset that has since been renamed or removed.
  expect(restore({ ...dateRange, preset: "Fortnight" })).toMatchObject(dateRange);
  expect(restore({ ...dateRange, preset: 7 })).toEqual(dateRange);
});

test("useDataTableStore skips localStorage writes for transient search and pageIndex changes", () => {
  const setItem = vi.spyOn(Storage.prototype, "setItem");
  const { setFilter, setSearch, setPagination } = tableActions("automatic_entries");
  setFilter("center_id", "2");
  const afterFilter = setItem.mock.calls.length;
  expect(afterFilter).toBe(1);

  setSearch("MH12");
  setPagination({ pageIndex: 2, pageSize: 15 });
  expect(setItem.mock.calls.length).toBe(afterFilter);
});
