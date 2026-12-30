import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

import { recordAutomaticEntry } from "@/device-ingest/pairing";

import { asD1, openDb } from "../device-ingest/sqlite-d1";
import { seedTenants, type SeededTenants } from "../server/seed-db";

let db: DatabaseSync;
let ids: SeededTenants;
let counter = 0;

beforeEach(() => {
  db = openDb();
  ids = seedTenants(db);
  counter = 0;
});

/** One reading through the real pairing batch: the second reading of a plate pairs the first. */
async function reading(plate: string, weight: number) {
  counter += 1;
  return recordAutomaticEntry(asD1(db), {
    centerId: ids.centers.oneA,
    factoryId: ids.factories.one,
    vehicleNumber: plate,
    weight,
    images: "[]",
    idempotencyKey: `019b1c2a-0000-7000-8000-${String(counter).padStart(12, "0")}`,
    createdAt: "2030-01-01T00:00:00.000Z",
  });
}

const weighments = () =>
  db
    .prepare("SELECT in_entry_id, out_entry_id, gross, tare, net, type FROM automatic_weighments")
    .all() as {
    in_entry_id: number;
    out_entry_id: number;
    gross: number;
    tare: number;
    net: number;
    type: string;
  }[];

describe("weighment derivations and generated net", () => {
  it("derives an inbound delivery: in 38000 then out 14000", async () => {
    await reading("MH12AB1234", 38000);
    await reading("MH12AB1234", 14000);
    expect(weighments()).toMatchObject([
      { gross: 38000, tare: 14000, net: 24000, type: "inbound" },
    ]);
  });

  it("derives an outbound dispatch: in 12500 then out 36500", async () => {
    await reading("MH12AB1234", 12500);
    await reading("MH12AB1234", 36500);
    expect(weighments()).toMatchObject([
      { gross: 36500, tare: 12500, net: 24000, type: "outbound" },
    ]);
  });

  it("derives a void pass-through for equal weights and voids both entries", async () => {
    await reading("MH12AB1234", 15000);
    await reading("MH12AB1234", 15000);
    expect(weighments()).toMatchObject([{ gross: 15000, tare: 15000, net: 0, type: "void" }]);
    const types = db.prepare("SELECT type FROM automatic_entries ORDER BY id").all();
    expect(types).toEqual([{ type: "void" }, { type: "void" }]);
  });

  it("keeps net equal to gross - tare when a weighment is updated", async () => {
    await reading("MH12AB1234", 38000);
    await reading("MH12AB1234", 14000);
    db.exec("UPDATE automatic_weighments SET tare = 20000");
    expect(weighments()[0]).toMatchObject({ gross: 38000, tare: 20000, net: 18000 });
  });

  it("rejects an explicit net, since it is a generated column", async () => {
    await reading("MH12AB1234", 38000);
    await reading("MH12AB1234", 14000);
    expect(() => db.exec("UPDATE automatic_weighments SET net = 1")).toThrow(/generated column/);
  });

  it("types the first reading 'in' and the paired second reading 'out'", async () => {
    const first = await reading("MH12AB1234", 38000);
    expect(first.row?.type).toBe("in");
    const second = await reading("MH12AB1234", 14000);
    expect(second.row?.weighment_id).not.toBeNull();
    expect(db.prepare("SELECT type FROM automatic_entries ORDER BY id").all()).toEqual([
      { type: "in" },
      { type: "out" },
    ]);
  });
});
