import { expect, test, vi } from "vitest";
import { quoteTotals } from "@/lib/quote";
import { getInitials } from "@/lib/utils";
import { paramsSchema } from "@/lib/api/factory-api/params";
import { mergePersistedTables, sanitizePersistedTables } from "@/stores/data-table/merge-persisted";
import { useDataTableStore } from "@/stores/data-table";
import { sanitizePersistedModes, useModeStore } from "@/stores/use-mode-store";
import { restoreDashboardDays, useDashboardRangeStore } from "@/stores/use-dashboard-range-store";
import { getDefaultTableState, type TableItemState } from "@/lib/table/defaults";

vi.mock("@/lib/supabase", () => ({ supabase: {} }));

test("quoteTotals preserves safe-integer precision on large subtotals", () => {
  const result = quoteTotals({
    items: [{ description: "Bulk", quantity: 100_000, unit_price: 99_999.99 }],
    gst_rate: 18,
  });
  expect(result.subtotal).toBe(999_999_900_000);
  expect(result.gst).toBe(179_999_982_000);
  expect(result.total).toBe(1_179_999_882_000);
  expect(Number.isSafeInteger(result.total)).toBe(true);
});

test("getInitials handles leading and repeated whitespace", () => {
  expect(getInitials("  alex   morgan  ")).toBe("AM");
  expect(getInitials("  solo")).toBe("SO");
});

test("factory API params deduplicate repeated types and reject wildcard-only vehicle_number", () => {
  const schema = paramsSchema({
    views: { automatic: "automatic_entries_view", manual: "manual_entries_view" },
    idFilters: ["id"],
    types: ["in", "out", "void"],
  });

  const parsed = schema.safeParse({ type: "in,in,out" });
  expect(parsed.success).toBe(true);
  if (parsed.success) expect(parsed.data.type).toEqual(["in", "out"]);

  expect(schema.safeParse({ vehicle_number: "%%%" }).success).toBe(false);
  expect(schema.safeParse({ vehicle_number: "___" }).success).toBe(false);
});

test("sanitizePersistedTables strips transient search/pageIndex, unsafe keys, and invalid slices", () => {
  const malicious = JSON.parse(
    JSON.stringify({
      tables: {
        __proto__: { search: "bad" },
        entries: {
          search: "KA01",
          pagination: { pageIndex: 4, pageSize: 30 },
          dateRange: { from: "not-a-date" },
          sorting: [{ id: "id", desc: true }],
          columnVisibility: { created_at: false, __proto__: true, bad: "yes" },
          filters: { center_id: "1", empty: "", __proto__: "x" },
        },
        users: {
          pagination: { pageSize: 999 },
        },
      },
    }),
  );

  const sanitized = sanitizePersistedTables(malicious);
  expect(Object.hasOwn(sanitized.tables, "__proto__")).toBe(false);
  expect(sanitized.tables.entries).toEqual({
    sorting: [{ id: "id", desc: true }],
    pagination: { pageSize: 30 },
    columnVisibility: { created_at: false },
    filters: { center_id: "1" },
  });
  expect(sanitized.tables.users?.pagination).toBeUndefined();

  const merged = mergePersistedTables(malicious, { tables: {} as Record<string, TableItemState> });
  expect(merged.tables.entries.search).toBe("");
  expect(merged.tables.entries.pagination).toEqual({ pageIndex: 0, pageSize: 30 });
  expect(merged.tables.users.pagination).toEqual({
    pageIndex: 0,
    pageSize: getDefaultTableState("users").pagination.pageSize,
  });

  const migrated = useDataTableStore.persist.getOptions().migrate?.(malicious, 0);
  expect(migrated).toEqual(sanitized);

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

test("mode store and dashboard range store validate and migrate v0 data safely", () => {
  const rawModes = {
    modes: { dashboard: "manual", entries: "bogus", weighments: "manual", changes: 42 },
  };
  expect(sanitizePersistedModes(rawModes)).toEqual({
    modes: {
      dashboard: "manual",
      entries: "automatic",
      weighments: "manual",
      changes: "automatic",
    },
  });
  expect(useModeStore.persist.getOptions().migrate?.(rawModes, 0)).toEqual({
    modes: {
      dashboard: "manual",
      entries: "automatic",
      weighments: "manual",
      changes: "automatic",
    },
  });

  expect(
    restoreDashboardDays(
      { from: "2026-12-28", to: "2026-12-20", pickedOn: "2026-12-28" },
      "2026-12-28",
    ),
  ).toEqual({ from: null, to: null, pickedOn: null });
  expect(
    restoreDashboardDays(
      { from: "2026-12-20", to: "2026-12-28", pickedOn: "2026-12-28" },
      "2026-12-28",
    ),
  ).toEqual({ from: "2026-12-20", to: "2026-12-28", pickedOn: "2026-12-28" });
  expect(useDashboardRangeStore.persist.getOptions().migrate?.({ from: "bad" }, 0)).toEqual({
    from: null,
    to: null,
    pickedOn: null,
  });
});
