import type { DatabaseSync } from "node:sqlite";
import { beforeEach, expect, test } from "vitest";

import { sha256Hex } from "@/device-ingest/center-auth";
import { ServiceError } from "@/server/http/errors";
import { addCenters, listFactories } from "@/server/onboarding/add-centers";
import { createFactory } from "@/server/onboarding/create-factory";

import { asD1, openDb } from "../device-ingest/sqlite-d1";

let sqlite: DatabaseSync;

beforeEach(() => {
  sqlite = openDb();
});

const rows = <T>(sql: string, ...args: Array<string | number>) =>
  sqlite.prepare(sql).all(...args) as T[];

test("listFactories returns every factory ordered by name with its center count", async () => {
  await createFactory(asD1(sqlite), { name: "Beta", centers: 1 });
  const alpha = await createFactory(asD1(sqlite), { name: "Alpha", centers: 3 });

  const factories = await listFactories(asD1(sqlite));

  expect(factories).toEqual([
    { id: alpha.factory.id, name: "Alpha", center_count: 3 },
    { id: 1, name: "Beta", center_count: 1 },
  ]);
});

test("addCenters appends numbered centers after existing ones and stores only key hashes", async () => {
  const { factory } = await createFactory(asD1(sqlite), { name: "Acme", centers: 2 });
  sqlite
    .prepare(
      "UPDATE centers SET name = 'Main gate' WHERE factory_id = ? AND name = 'Center 1 of Acme'",
    )
    .run(factory.id);

  const added = await addCenters(asD1(sqlite), { factory_id: factory.id, centers: 2 });

  expect(added.factory).toEqual({ id: factory.id, name: "Acme" });
  expect(added.centers.map((c) => c.name)).toEqual(["Center 3 of Acme", "Center 4 of Acme"]);
  for (const center of added.centers) expect(center.api_key).toMatch(/^[0-9a-f]{64}$/);

  const stored = rows<{ name: string; api_key_hash: string }>(
    "SELECT name, api_key_hash FROM centers WHERE factory_id = ? ORDER BY id",
    factory.id,
  );
  expect(stored.slice(2)).toEqual(
    await Promise.all(
      added.centers.map(async (c) => ({ name: c.name, api_key_hash: await sha256Hex(c.api_key) })),
    ),
  );
});

test("addCenters throws 404 when the factory does not exist", async () => {
  await expect(addCenters(asD1(sqlite), { factory_id: 404, centers: 1 })).rejects.toMatchObject({
    status: 404,
  });
  expect(rows<{ n: number }>("SELECT count(*) AS n FROM centers")[0].n).toBe(0);
});

test("addCenters turns a duplicate center name error into a 409 conflict", async () => {
  const { factory } = await createFactory(asD1(sqlite), { name: "Acme", centers: 1 });
  // Trigger a duplicate on Center 2 of Acme while returning stale names from SELECT centers.
  const realDb = asD1(sqlite);
  const raceDb: D1Database = {
    ...realDb,
    prepare(sql: string) {
      if (sql.includes("FROM centers")) {
        return {
          bind: () => ({
            all: async () => ({ results: [], success: true, meta: {} }),
          }),
        } as unknown as D1PreparedStatement;
      }
      return realDb.prepare(sql);
    },
  } as D1Database;

  await expect(addCenters(raceDb, { factory_id: factory.id, centers: 1 })).rejects.toEqual(
    new ServiceError("The factory's centers changed while adding. Try again.", 409),
  );
});
