import { expect, test } from "vitest";

import { runList } from "@/server/list/engine";
import { automaticWeighmentsSource } from "@/server/list/sources/automatic-weighments";
import { automaticWeighmentSchema } from "@/schemas/weighments";

import { openListDb, seedEntries } from "./drizzle-d1";

/**
 * seedEntries plus a weighment in factory two (entries 13, 14) and a plate correction that names
 * weighment 2 only through its weighment_id (its entry 3 is not in the pair).
 */
function open() {
  const { db, sqlite } = openListDb();
  const tenants = seedEntries(sqlite);
  sqlite.exec(`
    INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type)
      SELECT 13, 14, max(i.weight, o.weight), min(i.weight, o.weight), 'inbound'
      FROM automatic_entries i, automatic_entries o WHERE i.id = 13 AND o.id = 14;`);
  return { db, sqlite, tenants };
}

async function list(query = "", factory: "one" | "two" = "one") {
  const { db, sqlite, tenants } = open();
  const result = await runList(
    db,
    automaticWeighmentsSource,
    new URLSearchParams(query),
    tenants.factories[factory],
  );
  return { ...result, rows: new Map(result.data.map((row) => [row.id, row])), sqlite, db, tenants };
}

test("every row matches the B5 automatic weighment schema", async () => {
  const { data, total_count } = await list();
  expect(total_count).toBe(2);
  for (const row of data) expect(() => automaticWeighmentSchema.parse(row)).not.toThrow();
});

test("a row carries both entries, their centers, images and changes", async () => {
  const { rows } = await list();
  expect(rows.get(1)).toMatchObject({
    in_entry_id: 1,
    out_entry_id: 2,
    vehicle_number: "KA01CD5678",
    gross: 202,
    tare: 101,
    net: 101,
    in_weight: 101,
    out_weight: 202,
    type: "outbound",
    in_center_name: "Center One A",
    out_center_name: "Center One B",
    images: [],
  });
  expect(rows.get(1)?.changes.map((log) => [log.entry_id, log.actor_role])).toEqual([
    [1, "manager"],
  ]);
  expect(rows.get(2)?.changes.map((log) => log.action)).toEqual(["void"]);
});

test("plate_edited (F6): a correction on either entry or naming the weighment; a void log is not one", async () => {
  const { sqlite, db, tenants } = open();
  const edited = async () =>
    (
      await runList(db, automaticWeighmentsSource, new URLSearchParams(), tenants.factories.one)
    ).data
      .filter((row) => row.plate_edited)
      .map((row) => row.id);
  // 1: entry 1 corrected. 2: only a void log on entry 5.
  expect(await edited()).toEqual([1]);
  sqlite.exec(`INSERT INTO automatic_changes
    (entry_id, weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id)
    VALUES (3, 2, 'plate_correction', 'in', 'MH12AB0000', 'MH12AB1234', 'wrong plate', 'admin-1')`);
  expect((await edited()).sort()).toEqual([1, 2]);
});

test("split weighment keeps pre-split vehicle_number, scoped changes, and plate_edited=false", async () => {
  const { sqlite, db, tenants } = open();
  // Create weighment 4 between entries 3 & 4, then mark it split and log correction + split changes.
  sqlite.exec(`
    INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type)
      VALUES (3, 4, 304, 303, 'split');
    UPDATE automatic_entries SET vehicle_number = 'DL01ZZ9999' WHERE id = 3;
    INSERT INTO automatic_changes
      (entry_id, weighment_id, new_weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id, created_at)
      VALUES
      (3, 4, NULL, 'plate_correction', 'in', 'MH12AB1234', 'DL01ZZ9999', 'wrong plate', 'manager-1', '2026-12-15T10:00:00.000Z'),
      (4, 4, NULL, 'split', 'out', NULL, NULL, 'wrong plate', 'manager-1', '2026-12-15T10:00:01.000Z');
  `);
  const res = await runList(
    db,
    automaticWeighmentsSource,
    new URLSearchParams("type=split"),
    tenants.factories.one,
  );
  expect(res.data).toHaveLength(1);
  const splitRow = res.data[0]!;
  expect(() => automaticWeighmentSchema.parse(splitRow)).not.toThrow();
  expect(splitRow.vehicle_number).toBe("MH12AB1234");
  expect(splitRow.plate_edited).toBe(false);
  expect(splitRow.changes.map((c) => c.action)).toEqual([
    "split",
    "plate_correction",
    "plate_correction",
  ]);
});

test("factory scope: facets and search naming the other factory never widen it", async () => {
  for (const query of ["", "id=1,2,3", "search=center", "in_center_id=3", "out_center_id=3"]) {
    const one = await list(query);
    expect(one.data.every((row) => row.factory_id === one.tenants.factories.one)).toBe(true);
    const two = await list(query, "two");
    expect(two.data.every((row) => row.factory_id === two.tenants.factories.two)).toBe(true);
  }
  expect((await list("", "two")).data.map((row) => row.id)).toEqual([3]);
  expect((await list("in_center_id=3")).total_count).toBe(0);
});

test("search, filters and sort", async () => {
  expect((await list("search=KA01")).data.map((row) => row.id)).toEqual([1]);
  // gross 202 is weighment 1 only; net 101 is both.
  expect((await list("search=202")).data.map((row) => row.id)).toEqual([1]);
  expect((await list("search=101")).total_count).toBe(2);
  expect((await list("search=one b")).total_count).toBe(2);
  expect((await list("type=inbound")).total_count).toBe(0);
  expect((await list("type=outbound&id=2")).data.map((row) => row.id)).toEqual([2]);
  expect((await list("sort=gross:asc")).data.map((row) => row.gross)).toEqual([202, 606]);
  expect((await list("sort=gross:desc")).data.map((row) => row.gross)).toEqual([606, 202]);
});
