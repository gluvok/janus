import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import {
  correctEntryPlate,
  correctWeighmentPlate,
  createDatabase,
  createFactory,
  currentPairs,
  uploadReading,
  type TestFactory,
} from "./helpers/database.ts";

const TRUCK = "OD02AB1234";
const OTHER_TRUCK = "OD02AB9999";
const UNREAD = "NO_PLATE_DETECTED";

let db: PGlite;
let factory: TestFactory;

beforeAll(async () => {
  db = await createDatabase();
  factory = await createFactory(db, "Test Factory");
}, 60_000);
afterAll(() => db.close());
beforeEach(() => db.exec("BEGIN"));
afterEach(() => db.exec("ROLLBACK"));

const upload = (plate: string, weight: number, hoursAgo: number) =>
  uploadReading(db, factory, plate, weight, hoursAgo);
const correct = (entryId: number, plate: string, role?: string) =>
  correctEntryPlate(db, factory, entryId, plate, role);
const correctWeighment = (weighmentId: number | null, plate: string, role?: string) =>
  correctWeighmentPlate(db, factory, weighmentId as number, plate, role);
const pairs = () => currentPairs(db, factory);
const setWait = (hours: number | null) =>
  db.query("UPDATE factories SET pairing_wait_hours = $1 WHERE id = $2", [hours, factory.id]);

async function rows<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db.query<T>(sql, params)).rows;
}
const entryTypes = async () =>
  (await rows<{ type: string }>("SELECT type FROM automatic_entries ORDER BY id")).map(
    (row) => row.type,
  );

/** The same numbers on every run, so a failure can be repeated. */
function seededRandom(seed: number) {
  return (max: number) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % max;
  };
}

describe("a new automatic reading", () => {
  test("pairs with the vehicle's open reading", async () => {
    await upload(TRUCK, 30_000, 3);
    await upload(TRUCK, 10_000, 2);

    expect(await pairs()).toEqual([`${TRUCK} 30000>10000 inbound`]);
  });

  test("pairs however long the open reading waited when the factory has no limit", async () => {
    await upload(TRUCK, 30_000, 29 * 24);
    await upload(TRUCK, 10_000, 1);

    expect(await pairs()).toEqual([`${TRUCK} 30000>10000 inbound`]);
  });

  test("starts a new visit once the open reading has waited past the factory's limit", async () => {
    await setWait(24);
    await upload(TRUCK, 30_000, 30);
    const next = await upload(TRUCK, 31_000, 2);

    expect(next).toMatchObject({ type: "in", weighment_id: null });
    await upload(TRUCK, 10_000, 1);
    expect(await pairs()).toEqual([`${TRUCK} 31000>10000 inbound`]);
  });

  test("uses the wait saved in the factory's settings", async () => {
    await setWait(48);
    await upload(TRUCK, 30_000, 30);
    await upload(TRUCK, 10_000, 2);

    expect(await pairs()).toEqual([`${TRUCK} 30000>10000 inbound`]);
  });

  test("an exit that arrived before its late entrance still pairs with it", async () => {
    await upload(TRUCK, 10_000, 2);
    await upload(TRUCK, 30_000, 3);

    expect(await pairs()).toEqual([`${TRUCK} 30000>10000 inbound`]);
  });

  test("a late reading pairs with the reading next to it in time, not the last to arrive", async () => {
    await upload(TRUCK, 30_000, 20);
    await upload(TRUCK, 10_000, 19);
    // Open, and the last to arrive.
    await upload(TRUCK, 32_000, 1);
    await upload(TRUCK, 31_000, 10);
    await upload(TRUCK, 11_000, 9);

    expect(await pairs()).not.toContain(`${TRUCK} 31000>30000 inbound`);
    expect((await pairs())[0]).toBe(`${TRUCK} 30000>10000 inbound`);
  });

  test("a late reading taken between the two readings of a pair is left unpaired", async () => {
    await upload(TRUCK, 10_000, 9);
    await upload(TRUCK, 10_500, 7);
    const [existing] = await pairs();

    const before = await upload(TRUCK, 30_000, 10);
    const inside = await upload(TRUCK, 31_000, 8);

    expect(before).toMatchObject({ type: "in", weighment_id: null });
    expect(inside).toMatchObject({ type: "in", weighment_id: null });
    expect(await pairs()).toEqual([existing]);
  });

  test("the reading after a late unpaired one starts a visit", async () => {
    await upload(TRUCK, 10_000, 9);
    await upload(TRUCK, 10_500, 7);
    await upload(TRUCK, 31_000, 8);

    expect(await upload(TRUCK, 33_000, 1)).toMatchObject({ type: "in", weighment_id: null });
  });

  // One truck read twice, or another truck of the same weight misread as this one.
  test("of the same weight as the open one waits for the exit in its place", async () => {
    await upload(TRUCK, 30_000, 5);
    const again = await upload(TRUCK, 30_000, 4);
    expect(again).toMatchObject({ type: "in", weighment_id: null });
    await upload(TRUCK, 10_000, 3);
    expect(await pairs()).toEqual([`${TRUCK} 30000>10000 inbound`]);
    expect(await entryTypes()).toEqual(["in", "in", "out"]);

    await correct(again.entry_id, OTHER_TRUCK);

    expect(await pairs()).toEqual([`${TRUCK} 30000>10000 inbound`]);
    expect(await entryTypes()).toEqual(["in", "in", "out"]);
  });

  test("a late one pairs with the reading after it when the one before weighs the same", async () => {
    await upload(TRUCK, 10_000, 30);
    await upload(TRUCK, 32_000, 5);
    await upload(TRUCK, 10_000, 10);

    expect(await pairs()).toEqual([`${TRUCK} 10000>32000 outbound`]);
  });
});

describe("correcting an entry's plate", () => {
  test("repairs the visits that a missed reading flipped", async () => {
    await upload(TRUCK, 30_000, 10);
    const missed = await upload(UNREAD, 10_000, 9);
    await upload(TRUCK, 31_000, 8);
    await upload(TRUCK, 11_000, 7);
    await upload(TRUCK, 32_000, 6);
    expect(await pairs()).toEqual([
      `${TRUCK} 30000>31000 outbound`,
      `${TRUCK} 11000>32000 outbound`,
    ]);

    const result = await correct(missed.entry_id, TRUCK);

    expect(await pairs()).toEqual([`${TRUCK} 30000>10000 inbound`, `${TRUCK} 31000>11000 inbound`]);
    expect(result.weighment_ids).toHaveLength(2);
    expect(result.split_weighment_ids).toHaveLength(2);
    // The truck is still inside: its last reading waits for the exit.
    expect(await upload(TRUCK, 12_000, 1)).toMatchObject({ type: "out" });
  });

  test("repairs the visits of the truck a reading was wrongly saved under", async () => {
    await upload(TRUCK, 30_000, 10);
    const misread = await upload(TRUCK, 25_000, 9);
    await upload(TRUCK, 10_000, 8);
    await upload(TRUCK, 31_000, 7);
    await upload(TRUCK, 11_000, 6);

    await correct(misread.entry_id, OTHER_TRUCK);

    expect(await pairs()).toEqual([`${TRUCK} 30000>10000 inbound`, `${TRUCK} 31000>11000 inbound`]);
  });

  test("leaves later pairs alone once the visits are back in step", async () => {
    await setWait(24);
    await upload(TRUCK, 30_000, 60);
    const missed = await upload(UNREAD, 10_000, 59);
    await upload(TRUCK, 31_000, 5);
    const later = await upload(TRUCK, 11_000, 4);

    const result = await correct(missed.entry_id, TRUCK);

    expect(result.split_weighment_ids).toEqual([]);
    expect(result.weighment_ids).toHaveLength(1);
    const [row] = await rows<{ type: string }>(
      "SELECT type FROM automatic_weighments WHERE id = $1",
      [later.weighment_id],
    );
    expect(row.type).toBe("inbound");
  });

  test("never voids two readings of the same weight", async () => {
    await upload(TRUCK, 10_000, 5);
    const misread = await upload(OTHER_TRUCK, 10_000, 4);

    const result = await correct(misread.entry_id, TRUCK);

    expect(result.weighment_ids).toEqual([]);
    expect(await entryTypes()).toEqual(["in", "in"]);
  });

  test("doesn't pair with a reading older than the factory's wait", async () => {
    await setWait(24);
    await upload(TRUCK, 30_000, 40);
    const misread = await upload(OTHER_TRUCK, 10_000, 4);

    expect((await correct(misread.entry_id, TRUCK)).weighment_ids).toEqual([]);
  });

  test("records who caused every split, and where each entry went", async () => {
    const first = await upload(TRUCK, 30_000, 10);
    const missed = await upload(UNREAD, 10_000, 9);
    const second = await upload(TRUCK, 31_000, 8);

    const { weighment_ids, split_weighment_ids } = await correct(missed.entry_id, TRUCK);

    const changes = await rows(
      `SELECT entry_id, action, entry_type, weighment_id, new_weighment_id, actor_id
       FROM automatic_changes ORDER BY id`,
    );
    const actor_id = factory.adminId;
    expect(changes).toEqual([
      {
        entry_id: missed.entry_id,
        action: "plate_correction",
        entry_type: "in",
        weighment_id: null,
        new_weighment_id: weighment_ids[0],
        actor_id,
      },
      {
        entry_id: first.entry_id,
        action: "split",
        entry_type: "in",
        weighment_id: split_weighment_ids[0],
        new_weighment_id: weighment_ids[0],
        actor_id,
      },
      {
        entry_id: second.entry_id,
        action: "split",
        entry_type: "out",
        weighment_id: split_weighment_ids[0],
        new_weighment_id: null,
        actor_id,
      },
    ]);
  });

  test("a split weighment keeps its plate, even after its entries are corrected again", async () => {
    const first = await upload(TRUCK, 30_000, 10);
    const missed = await upload(UNREAD, 10_000, 9);
    await upload(TRUCK, 31_000, 8);
    const { split_weighment_ids } = await correct(missed.entry_id, TRUCK);
    const plateOfSplit = async () =>
      (
        await rows<{ vehicle_number: string }>(
          "SELECT vehicle_number FROM automatic_weighments_view WHERE id = $1",
          [split_weighment_ids[0]],
        )
      )[0].vehicle_number;
    expect(await plateOfSplit()).toBe(TRUCK);

    await correct(first.entry_id, OTHER_TRUCK);

    expect(await plateOfSplit()).toBe(TRUCK);
  });

  test("doesn't use up the one edit of the other entries it re-pairs", async () => {
    await upload(TRUCK, 30_000, 10);
    const missed = await upload(UNREAD, 10_000, 9);
    const other = await upload(TRUCK, 31_000, 8);
    await correct(missed.entry_id, TRUCK, "operator");

    await expect(correct(other.entry_id, OTHER_TRUCK, "operator")).resolves.toBeDefined();
  });

  test("leaves the same plate at another factory alone", async () => {
    const other = await createFactory(db, "Other Factory");
    await uploadReading(db, other, TRUCK, 40_000, 9.5);
    const misread = await upload(OTHER_TRUCK, 10_000, 9);

    expect((await correct(misread.entry_id, TRUCK)).weighment_ids).toEqual([]);
  });

  // The rule behind all of the above, on random visits: a corrected plate leaves the same pairs
  // as if the camera had read it right.
  test("gives the pairs a correct reading would have given", async () => {
    const random = seededRandom(7);
    const twin = await createFactory(db, "Twin Factory");

    for (let round = 0; round < 40; round += 1) {
      const plates = [`OD01AA${1000 + round}`, `OD02BB${1000 + round}`];
      let hoursAgo = 300;
      const readings = Array.from({ length: 4 + random(9) }, (_, index) => {
        hoursAgo -= random(5) === 0 ? 25 + random(5) : 1 + random(6);
        return { plate: plates[random(2)], weight: 10_000 + index * 137 + random(100), hoursAgo };
      });
      const misreadIndex = random(readings.length);
      const wrongPlate =
        random(3) === 0 ? UNREAD : plates.find((p) => p !== readings[misreadIndex].plate)!;

      let misreadId = 0;
      for (const [index, { plate, weight, hoursAgo: at }] of readings.entries()) {
        await uploadReading(db, twin, plate, weight, at);
        const isMisread = index === misreadIndex;
        const entry = await upload(isMisread ? wrongPlate : plate, weight, at);
        if (isMisread) misreadId = entry.entry_id;
      }
      await correct(misreadId, readings[misreadIndex].plate);

      expect(await pairs(), `round ${round}`).toEqual(await currentPairs(db, twin));
    }
  }, 60_000);
});

describe("correcting a weighment's plate", () => {
  test("re-pairs visits whose exit and next entrance were both misread", async () => {
    await upload(TRUCK, 30_000, 10);
    await upload(OTHER_TRUCK, 10_000, 9);
    const misread = await upload(OTHER_TRUCK, 31_000, 8);
    await upload(TRUCK, 11_000, 7);

    const result = await correctWeighment(misread.weighment_id, TRUCK);

    expect(await pairs()).toEqual([`${TRUCK} 30000>10000 inbound`, `${TRUCK} 31000>11000 inbound`]);
    expect(result.weighment_ids).toHaveLength(2);
    expect(result.split_weighment_ids).toHaveLength(2);
  });

  test("keeps the weighment when its two readings still belong together", async () => {
    await upload(TRUCK, 30_000, 10);
    await upload(TRUCK, 10_000, 9);
    await upload(OTHER_TRUCK, 31_000, 8);
    const misread = await upload(OTHER_TRUCK, 11_000, 7);

    expect(await correctWeighment(misread.weighment_id, TRUCK)).toEqual({
      weighment_ids: [],
      split_weighment_ids: [],
    });
    expect(await pairs()).toEqual([`${TRUCK} 30000>10000 inbound`, `${TRUCK} 31000>11000 inbound`]);
    expect(
      await rows("SELECT action, weighment_id, new_weighment_id FROM automatic_changes"),
    ).toEqual(
      Array.from({ length: 2 }, () => ({
        action: "plate_correction",
        weighment_id: misread.weighment_id,
        new_weighment_id: misread.weighment_id,
      })),
    );
  });

  test("pairs the readings of the old plate that the misread ones kept apart", async () => {
    await upload(TRUCK, 10_000, 10);
    await upload(TRUCK, 10_000, 9);
    const misread = await upload(TRUCK, 30_000, 8);
    await upload(TRUCK, 31_000, 7);

    await correctWeighment(misread.weighment_id, OTHER_TRUCK);

    expect(await pairs()).toEqual([
      `${TRUCK} 10000>31000 outbound`,
      `${OTHER_TRUCK} 10000>30000 outbound`,
    ]);
  });

  test("uses up an operator's one correction, also on the weighments it formed", async () => {
    await upload(TRUCK, 30_000, 10);
    await upload(OTHER_TRUCK, 10_000, 9);
    const misread = await upload(OTHER_TRUCK, 31_000, 8);

    const { weighment_ids } = await correctWeighment(misread.weighment_id, TRUCK, "operator");

    expect(weighment_ids).toHaveLength(1);
    await expect(correctWeighment(weighment_ids[0], OTHER_TRUCK, "operator")).rejects.toThrow(
      "Plate has already been edited once",
    );
  });

  test("records where every entry of a split weighment went", async () => {
    const entrance = await upload(TRUCK, 30_000, 10);
    const first = await upload(OTHER_TRUCK, 10_000, 9);
    const second = await upload(OTHER_TRUCK, 31_000, 8);
    const exit = await upload(TRUCK, 11_000, 7);

    const { weighment_ids } = await correctWeighment(second.weighment_id, TRUCK, "operator");

    const change = (entry: { entry_id: number }, action: string, from: number, to: number) => ({
      entry_id: entry.entry_id,
      action,
      weighment_id: from,
      new_weighment_id: to,
    });
    const misreadPair = second.weighment_id as number;
    const flippedPair = exit.weighment_id as number;
    expect(
      await rows(
        "SELECT entry_id, action, weighment_id, new_weighment_id FROM automatic_changes ORDER BY id",
      ),
    ).toEqual([
      change(first, "plate_correction", misreadPair, weighment_ids[0]),
      change(second, "plate_correction", misreadPair, weighment_ids[1]),
      change(entrance, "split", flippedPair, weighment_ids[0]),
      change(exit, "split", flippedPair, weighment_ids[1]),
    ]);
    const [split] = await rows<{ vehicle_number: string }>(
      "SELECT vehicle_number FROM automatic_weighments_view WHERE id = $1",
      [misreadPair],
    );
    expect(split.vehicle_number).toBe(OTHER_TRUCK);
  });
});

// The rule behind both kinds of correction, on random readings of few plates and weights: after
// every step the pairs are the ones the current plates would have given from the start.
test.each([
  ["a 24-hour limit", 24],
  ["no limit", null],
])(
  "with %s, the pairs always follow from the plates",
  async (_, limit) => {
    await setWait(limit);
    const random = seededRandom(11);
    const plates = [TRUCK, OTHER_TRUCK, UNREAD];
    const readings: { id: number; plate: string; weight: number; hoursAgo: number }[] = [];
    const expectedPairs = () => {
      const expected: number[][] = [];
      for (const plate of [TRUCK, OTHER_TRUCK]) {
        let open: (typeof readings)[number] | undefined;
        for (const reading of readings.filter((r) => r.plate === plate)) {
          const isPartner =
            open &&
            open.hoursAgo - reading.hoursAgo <= (limit ?? Infinity) &&
            open.weight !== reading.weight;
          if (isPartner) expected.push([open!.id, reading.id]);
          open = isPartner ? undefined : reading;
        }
      }
      return expected.sort(([a], [b]) => a - b);
    };

    for (let round = 0, hoursAgo = 710; round < 120; round += 1) {
      // Steps of 2.5 hours, so no gap is exactly the 24-hour wait.
      hoursAgo -= random(8) === 0 ? 25 : 2.5;
      const reading = { plate: plates[random(3)], weight: 1_000 * (1 + random(4)), hoursAgo };
      const { entry_id } = await upload(reading.plate, reading.weight, hoursAgo);
      readings.push({ id: entry_id, ...reading });

      const wrong = readings[random(readings.length)];
      const plate = wrong.plate === TRUCK ? OTHER_TRUCK : TRUCK;
      const [weighment] = await rows<{ id: number; entries: number[] }>(
        `SELECT id, ARRAY[in_entry_id, out_entry_id] AS entries FROM automatic_weighments
       WHERE $1 IN (active_in_entry_id, active_out_entry_id)`,
        [wrong.id],
      );
      const both = weighment !== undefined && random(2) === 0;
      if (both) await correctWeighment(weighment.id, plate);
      else await correct(wrong.id, plate);
      for (const r of readings) {
        if (both ? weighment.entries.includes(r.id) : r === wrong) r.plate = plate;
      }

      const current = await rows<{ pair: number[] }>(
        `SELECT ARRAY[in_entry_id, out_entry_id] AS pair FROM automatic_weighments
       WHERE type <> 'split' ORDER BY in_entry_id`,
      );
      expect(
        current.map((row) => row.pair),
        `round ${round}`,
      ).toEqual(expectedPairs());
    }
  },
  60_000,
);

describe("the day a weighment counts on", () => {
  const netBetween = async (fromHoursAgo: number, toHoursAgo: number) => {
    const at = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
    const [{ stats }] = await rows<{ stats: { automatic: { inboundNet: number } } }>(
      "SELECT get_dashboard_stats($1, $2, $3) AS stats",
      [factory.id, at(fromHoursAgo), at(toHoursAgo)],
    );
    return stats.automatic.inboundNet;
  };

  test("is the day it was weighed, not the day its plate was corrected", async () => {
    await upload(TRUCK, 30_000, 20 * 24);
    const misread = await upload(OTHER_TRUCK, 10_000, 20 * 24 - 1);
    await correct(misread.entry_id, TRUCK);

    expect(await netBetween(21 * 24, 19 * 24)).toBe(20_000);
    expect(await netBetween(24, 0)).toBe(0);
  });
});

describe("a manual reading", () => {
  const enter = async (weight: number) =>
    (
      await rows<{ entry: { type: string; weighment_id: number | null } }>(
        "SELECT create_manual_entry($1, $2, $3, $4, $5, '{}') AS entry",
        [factory.id, factory.adminId, factory.centerIds[0], TRUCK, weight],
      )
    )[0].entry;
  const ageEntries = (hours: number) =>
    db.query("UPDATE manual_entries SET created_at = now() - make_interval(hours => $1)", [hours]);

  test("pairs with an open one inside the factory's wait", async () => {
    await enter(30_000);
    await ageEntries(20);

    expect(await enter(10_000)).toMatchObject({ type: "out" });
  });

  test("pairs with one of any age when the factory has no limit", async () => {
    await enter(30_000);
    await ageEntries(400 * 24);

    expect(await enter(10_000)).toMatchObject({ type: "out" });
  });

  test("starts a new visit after the factory's wait", async () => {
    await setWait(24);
    await enter(30_000);
    await ageEntries(25);

    expect(await enter(10_000)).toMatchObject({ type: "in", weighment_id: null });
  });
});

test("a factory's wait starts without a limit, and a limit stays within 1 to 168", async () => {
  const [row] = await rows<{ pairing_wait_hours: number | null }>(
    "SELECT pairing_wait_hours FROM factories WHERE id = $1",
    [factory.id],
  );
  expect(row.pairing_wait_hours).toBeNull();
  await db.exec("SAVEPOINT before_invalid");
  await expect(setWait(0)).rejects.toThrow(/check constraint/);
  await db.exec("ROLLBACK TO before_invalid");
  await expect(setWait(169)).rejects.toThrow(/check constraint/);
});
