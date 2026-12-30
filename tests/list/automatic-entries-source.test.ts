import { expect, test } from "vitest";

import { type ListSource, runList } from "@/server/list/engine";
import { automaticEntriesSource } from "@/server/list/sources/automatic-entries";
import { automaticEntrySchema } from "@/schemas/entries";

import { openListDb, seedEntries } from "./drizzle-d1";

async function listAll(query = "") {
  const { db, sqlite } = openListDb();
  const tenants = seedEntries(sqlite);
  const result = await runList(
    db,
    automaticEntriesSource,
    new URLSearchParams(query),
    tenants.factories.one,
    { all: true },
  );
  return { rows: new Map(result.data.map((row) => [row.id, row])), db, sqlite, tenants };
}

test("every row matches the B5 automatic entry schema", async () => {
  const { rows } = await listAll();
  expect(rows.size).toBe(12);
  for (const row of rows.values()) expect(() => automaticEntrySchema.parse(row)).not.toThrow();
});

test("paired entries carry the weighment, its linked entry and both entries' changes", async () => {
  const { rows } = await listAll();
  const one = rows.get(1);
  expect(one).toMatchObject({
    is_linked: true,
    weighment_id: 1,
    weighment_type: "outbound",
    linked_entry_id: 2,
    linked_entry_weight: 202,
    linked_entry_center_name: "Center One B",
  });
  expect(rows.get(2)).toMatchObject({
    linked_entry_id: 1,
    linked_entry_center_name: "Center One A",
  });
  expect(one?.weighment).toMatchObject({
    id: 1,
    in_entry_id: 1,
    out_entry_id: 2,
    gross: 202,
    tare: 101,
    net: 101,
    in_weight: 101,
    out_weight: 202,
    in_center_name: "Center One A",
    out_center_name: "Center One B",
    plate_edited: true,
  });
  expect(one?.weighment?.changes.map((log) => log.entry_id)).toEqual([1]);
  expect(one?.changes[0]).toMatchObject({
    action: "plate_correction",
    actor_id: "manager-1",
    actor_role: "manager",
    weighment_id: 1,
  });
  expect(rows.get(4)).toMatchObject({
    is_linked: false,
    weighment: null,
    linked_entry_id: null,
    changes: [],
  });
});

test("plate_edited: own correction, or one on the current weighment (F6); a void log is not one", async () => {
  const { rows } = await listAll();
  const edited = [...rows.values()].filter((row) => row.plate_edited).map((row) => row.id);
  // 3: own correction. 1: own correction carrying weighment 1. 2: only through weighment 1.
  expect(edited.sort((a, b) => a - b)).toEqual([1, 2, 3]);
  expect(rows.get(5)?.changes[0]?.action).toBe("void");
  expect(rows.get(6)?.weighment?.plate_edited).toBe(false);
});

test("split weighments are ignored by entry pairing and rows never duplicate", async () => {
  const { db, sqlite } = openListDb();
  const tenants = seedEntries(sqlite);
  // Seed a split weighment referencing entry 1 & 2 alongside the active weighment (id 1).
  sqlite.exec(`
    INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type)
      VALUES (1, 2, 202, 101, 'split');
    INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type)
      VALUES (3, 4, 303, 104, 'split');`);
  const res = await runList(
    db,
    automaticEntriesSource,
    new URLSearchParams(),
    tenants.factories.one,
    { all: true },
  );
  const byId = new Map(res.data.map((row) => [row.id, row]));
  expect(res.data).toHaveLength(12);
  expect(byId.get(1)?.weighment_id).toBe(1);
  expect(byId.get(1)?.weighment?.type).toBe("outbound");
  expect(byId.get(3)?.weighment_id).toBeNull();
  expect(byId.get(3)?.is_linked).toBe(false);
});

test("two factories: every registered source returns only the session factory's rows", async () => {
  const sources: ListSource<never, { id: number; factory_id: number }>[] = [
    automaticEntriesSource as unknown as ListSource<never, { id: number; factory_id: number }>,
  ];
  const { db, sqlite, tenants } = await listAll();
  for (const source of sources) {
    for (const [factoryId, expected] of [
      [tenants.factories.one, 12],
      [tenants.factories.two, 3],
    ] as const) {
      // Facets and search naming the other factory's rows and centers must not widen the scope.
      for (const query of [
        "",
        "id=1,13,14,15",
        "search=center",
        `center_id=${tenants.centers.two}`,
      ]) {
        const { data, total_count } = await runList(
          db,
          source,
          new URLSearchParams(query),
          factoryId,
        );
        expect(data.every((row) => row.factory_id === factoryId)).toBe(true);
        expect(total_count).toBeLessThanOrEqual(expected);
      }
      const { total_count } = await runList(db, source, new URLSearchParams(""), factoryId);
      expect(total_count).toBe(expected);
    }
  }
  expect(sqlite.prepare("SELECT count(*) AS n FROM automatic_entries").get()).toEqual({ n: 15 });
});
