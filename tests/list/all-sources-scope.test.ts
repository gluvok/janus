import { expect, test } from "vitest";

import { type ListSource, runList } from "@/server/list/engine";
import { automaticChangelogsSource } from "@/server/list/sources/automatic-changelogs";
import { automaticEntriesSource } from "@/server/list/sources/automatic-entries";
import { automaticWeighmentsSource } from "@/server/list/sources/automatic-weighments";
import { centersSource } from "@/server/list/sources/centers";
import { manualChangelogsSource } from "@/server/list/sources/manual-changelogs";
import { manualEntriesSource } from "@/server/list/sources/manual-entries";
import { manualWeighmentsSource } from "@/server/list/sources/manual-weighments";
import { usersSource } from "@/server/list/sources/users";

import { STAFF, seedStaff } from "../server/seed-db";
import { openListDb, seedEntries } from "./drizzle-d1";

type Id = number | string;
type AnySource = ListSource<never, { id: Id }>;
type Factory = "one" | "two";

/**
 * Both factories get rows in every listed table: seedEntries and seedStaff, plus a factory-two
 * automatic weighment (13, 14) and changelog, and manual entries, weighments and changelogs in both.
 */
function open() {
  const { db, sqlite } = openListDb();
  const tenants = seedEntries(sqlite);
  seedStaff(sqlite, tenants);
  const { oneA, oneB, two } = tenants.centers;
  sqlite.exec(`
    INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type)
      SELECT 13, 14, max(i.weight, o.weight), min(i.weight, o.weight), 'inbound'
      FROM automatic_entries i, automatic_entries o WHERE i.id = 13 AND o.id = 14;
    INSERT INTO automatic_changelogs (entry_id, weighment_id, action, entry_type, reason, actor_id, created_at)
      VALUES (13, 3, 'void', 'in', 'other factory log', 'admin-2', '2026-12-14T12:00:00.000Z');
    INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, type, created_at) VALUES
      (${oneA}, 'operator-1', 'MH12AB1234', 1000, 'in', '2026-12-14T01:00:00.000Z'),
      (${oneB}, 'operator-1', 'MH12AB1234', 400, 'out', '2026-12-14T02:00:00.000Z'),
      (${oneA}, 'manager-1', 'KA01CD5678', 700, 'in', '2026-12-14T03:00:00.000Z'),
      (${two}, 'admin-2', 'MH12AB1234', 900, 'in', '2026-12-14T04:00:00.000Z'),
      (${two}, 'admin-2', 'MH12AB1234', 300, 'out', '2026-12-14T05:00:00.000Z');
    INSERT INTO manual_weighments (in_entry_id, out_entry_id, gross, tare, type) VALUES
      (1, 2, 1000, 400, 'inbound'),
      (4, 5, 900, 300, 'inbound');
    INSERT INTO manual_changelogs (entry_id, weighment_id, action, entry_type, reason, actor_id, created_at) VALUES
      (1, 1, 'void', 'in', 'duplicate reading', 'manager-1', '2026-12-14T09:00:00.000Z'),
      (3, NULL, 'void', 'in', 'duplicate reading', 'admin-1', '2026-12-14T10:00:00.000Z'),
      (4, 2, 'void', 'in', 'other factory log', 'admin-2', '2026-12-14T11:00:00.000Z');`);
  return { db, tenants };
}

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);
const staff = (factory: Factory) =>
  Object.values(STAFF)
    .filter((s) => s.factory === factory)
    .map((s) => s.id);

test("two factories: every list source returns only the session factory's seeded rows", async () => {
  const { db, tenants } = open();
  const { centers } = tenants;
  // Seeded ids per factory; the sets are disjoint, so an id from the wrong set is a leak.
  const sources: [string, AnySource, Record<Factory, Id[]>][] = [
    ["automatic entries", automaticEntriesSource, { one: range(1, 12), two: range(13, 15) }],
    ["automatic weighments", automaticWeighmentsSource, { one: [1, 2], two: [3] }],
    ["automatic changelogs", automaticChangelogsSource, { one: [1, 2, 3], two: [4] }],
    ["manual entries", manualEntriesSource, { one: [1, 2, 3], two: [4, 5] }],
    ["manual weighments", manualWeighmentsSource, { one: [1], two: [2] }],
    ["manual changelogs", manualChangelogsSource, { one: [1, 2], two: [3] }],
    ["centers", centersSource, { one: [centers.oneA, centers.oneB], two: [centers.two] }],
    [
      "users",
      usersSource,
      {
        one: ["admin-1", "manager-1", "operator-1", ...staff("one")],
        two: ["admin-2", ...staff("two")],
      },
    ],
  ].map(([name, source, ids]) => [
    name as string,
    source as unknown as AnySource,
    ids as Record<Factory, Id[]>,
  ]);

  for (const [name, source, ids] of sources) {
    for (const [own, other] of [
      ["one", "two"],
      ["two", "one"],
    ] as const) {
      const otherIds = ids[other].join(",");
      const otherCenter = own === "one" ? centers.two : centers.oneA;
      const otherActor = own === "one" ? "admin-2" : "admin-1";
      // Searches and facets that name the other factory's rows, centers and people.
      const hostile = [
        `id=${otherIds}`,
        `center_id=${otherCenter}`,
        `in_center_id=${otherCenter}`,
        `out_center_id=${otherCenter}`,
        `actor_id=${otherActor}`,
        `creator_id=${otherActor}`,
        `in_creator_id=${otherActor}`,
        `search=${own === "one" ? "Center Two" : "Center One"}`,
        `search=${otherActor}`,
        `search=${ids[other][0]}`,
      ];
      const all = await runList(db, source, new URLSearchParams(), tenants.factories[own], {
        all: true,
      });
      expect(all.data.map((row) => row.id).sort(), `${name} as factory ${own}`).toEqual(
        [...ids[own]].sort(),
      );
      for (const query of hostile) {
        const { data } = await runList(
          db,
          source,
          new URLSearchParams(query),
          tenants.factories[own],
          {
            all: true,
          },
        );
        const leaked = data.map((row) => row.id).filter((id) => !ids[own].includes(id));
        expect(leaked, `${name} as factory ${own} with ${query}`).toEqual([]);
      }
    }
  }
});
