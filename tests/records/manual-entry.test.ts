import type { DatabaseSync } from "node:sqlite";

import fc from "fast-check";
import { afterEach, describe, expect, test, vi } from "vitest";

import { ServiceError, toErrorResponse } from "@/server/http/errors";
import type { SessionUser } from "@/server/http/with-user";
import { checkManualEntry, createManualEntry } from "@/server/records/manual-entry";

import { asD1, openDb } from "../device-ingest/sqlite-d1";
import { seedTenants } from "../server/seed-db";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const PLATE = "MH12AB1234";
const DUPLICATE_TEXT =
  "This reading was already recorded a moment ago. Refresh the table to see it.";

afterEach(() => {
  vi.restoreAllMocks();
});

type BatchMode = "real" | "unknown-before" | "lost-after" | "fk";

/** Shim D1 whose batch can fail on demand: before running, or after committing. */
function setup() {
  const sqlite = openDb();
  const tenants = seedTenants(sqlite);
  const base = asD1(sqlite);
  const state = { mode: "real" as BatchMode };
  const db = {
    prepare: base.prepare.bind(base),
    batch: async (statements: D1PreparedStatement[]) => {
      if (state.mode === "unknown-before") throw new Error("network lost");
      if (state.mode === "fk") throw new Error("D1_ERROR: FOREIGN KEY constraint failed");
      const results = await base.batch(statements);
      if (state.mode === "lost-after") throw new Error("network lost");
      return results;
    },
  } as unknown as D1Database;
  const put = vi.fn(async (_key: string) => null);
  const del = vi.fn(async (_keys: string[]) => undefined);
  const storage = { put, delete: del };
  const operator: SessionUser = {
    id: tenants.users.operatorOne,
    name: "Operator",
    username: "operator-1",
    role: "operator",
    factoryId: tenants.factories.one,
  };
  return { sqlite, tenants, db, storage, state, operator };
}

type Setup = ReturnType<typeof setup>;

function post(fields: {
  center: number;
  weight: number | string;
  plate?: string;
  photos?: number;
}) {
  const body = new FormData();
  body.set("vehicle_number", fields.plate ?? PLATE);
  body.set("center_id", String(fields.center));
  body.set("weight", String(fields.weight));
  for (let i = 0; i < (fields.photos ?? 1); i++) {
    body.append("images", new File([JPEG], "p.jpg", { type: "image/jpeg" }));
  }
  return new Request("http://localhost/api/entries/manual", { method: "POST", body });
}

async function send(s: Setup, request: Request, user = s.operator) {
  const res = await createManualEntry(
    request,
    { db: s.db, storage: s.storage as never },
    user,
  ).catch(toErrorResponse);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const putKeys = (s: Setup) => s.storage.put.mock.calls.map(([key]) => key);
const deletedKeys = (s: Setup) => s.storage.delete.mock.calls.flatMap(([keys]) => keys);
const referencedKeys = (sqlite: DatabaseSync) =>
  sqlite
    .prepare("SELECT j.value AS key FROM manual_entries, json_each(images) j")
    .all()
    .map((row) => String(row.key));

describe("checkManualEntry (pre-read)", () => {
  test("another factory's center is 400 Center not found.", async () => {
    const s = setup();
    await expect(
      checkManualEntry(s.db, s.tenants.factories.one, {
        centerId: s.tenants.centers.two,
        weight: 5,
      }),
    ).rejects.toMatchObject({ status: 400, message: "Center not found." });
  });

  test("a weight that rounds below 1 kg is 400", async () => {
    const s = setup();
    const err = await checkManualEntry(s.db, s.tenants.factories.one, {
      centerId: s.tenants.centers.oneA,
      weight: 0.4,
    }).catch((error: unknown) => error);
    expect(err).toBeInstanceOf(ServiceError);
    expect(err).toMatchObject({ status: 400, message: "Weight must be at least 1 kg." });
  });

  test("a center in the factory gives the whole-kg weight", async () => {
    const s = setup();
    const weight = await checkManualEntry(s.db, s.tenants.factories.one, {
      centerId: s.tenants.centers.oneA,
      weight: 1234.5,
    });
    expect(weight).toBe(1235);
  });
});

describe("createManualEntry", () => {
  test("another factory's center is 400 and nothing is uploaded", async () => {
    const s = setup();
    const res = await send(s, post({ center: s.tenants.centers.two, weight: 100 }));
    expect(res).toEqual({ status: 400, body: { error: "Center not found." } });
    expect(s.storage.put).not.toHaveBeenCalled();
  });

  test("a PNG declared as JPEG is 400 and nothing is uploaded", async () => {
    const s = setup();
    const request = post({ center: s.tenants.centers.oneA, weight: 100, photos: 0 });
    const body = await request.formData();
    body.append(
      "images",
      new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "p.jpg", { type: "image/jpeg" }),
    );
    const res = await send(s, new Request(request.url, { method: "POST", body }));
    expect(res).toEqual({
      status: 400,
      body: { error: "Photo content does not match its file type." },
    });
    expect(s.storage.put).not.toHaveBeenCalled();
  });

  test("an in reading then an out reading with the same plate pair into a manual weighment", async () => {
    const s = setup();
    const first = await send(s, post({ center: s.tenants.centers.oneA, weight: 12000 }));
    expect(first).toEqual({
      status: 201,
      body: {
        data: { entry_id: 1, type: "in", weighment_id: null },
        message: "Manual entry recorded successfully.",
      },
    });
    const second = await send(s, post({ center: s.tenants.centers.oneB, weight: 8000 }));
    expect(second.status).toBe(201);
    expect(second.body.data).toEqual({ entry_id: 2, type: "out", weighment_id: 1 });

    const weighment = s.sqlite.prepare("SELECT * FROM manual_weighments").all();
    expect(weighment).toMatchObject([
      {
        id: 1,
        in_entry_id: 1,
        out_entry_id: 2,
        gross: 12000,
        tare: 8000,
        net: 4000,
        type: "inbound",
      },
    ]);
    const entries = s.sqlite
      .prepare("SELECT id, type, creator_id, images FROM manual_entries ORDER BY id")
      .all();
    expect(entries).toMatchObject([
      { id: 1, type: "in", creator_id: "operator-1" },
      { id: 2, type: "out", creator_id: "operator-1" },
    ]);
    expect(JSON.parse(String(entries[1]?.images))).toEqual([putKeys(s)[1]]);
  });

  test("another factory's reading of the same plate is never a pairing candidate", async () => {
    const s = setup();
    s.sqlite.exec(`INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, type)
                   VALUES (${s.tenants.centers.two}, 'admin-2', '${PLATE}', 9000, 'in')`);
    const res = await send(s, post({ center: s.tenants.centers.oneA, weight: 12000 }));
    expect(res.body.data).toEqual({ entry_id: 2, type: "in", weighment_id: null });
  });

  test("a duplicate within 1 minute is 409 and its uploaded keys are deleted", async () => {
    const s = setup();
    expect((await send(s, post({ center: s.tenants.centers.oneA, weight: 700 }))).status).toBe(201);
    const res = await send(s, post({ center: s.tenants.centers.oneA, weight: 700, photos: 2 }));
    expect(res).toEqual({ status: 409, body: { error: DUPLICATE_TEXT } });
    const duplicateKeys = putKeys(s).slice(1);
    expect(duplicateKeys).toHaveLength(2);
    expect(s.storage.delete).toHaveBeenCalledWith(duplicateKeys);
    expect(s.sqlite.prepare("SELECT count(*) AS n FROM manual_entries").get()).toEqual({ n: 1 });
  });

  test("the same reading after more than a minute is recorded", async () => {
    const s = setup();
    s.sqlite
      .exec(`INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, created_at)
                   VALUES (${s.tenants.centers.oneA}, 'operator-1', '${PLATE}', 700,
                           strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-61 seconds'))`);
    const res = await send(s, post({ center: s.tenants.centers.oneA, weight: 700 }));
    expect(res.status).toBe(201);
  });

  test("an unknown batch error is 500: nothing is deleted and the orphan keys are logged", async () => {
    const s = setup();
    s.state.mode = "unknown-before";
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await send(s, post({ center: s.tenants.centers.oneA, weight: 100, photos: 2 }));
    expect(res).toEqual({ status: 500, body: { error: "Internal Server Error" } });
    expect(s.storage.delete).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith("entries/manual: cleanup skipped", { keys: putKeys(s) });
    expect(JSON.stringify(res.body)).not.toContain("network lost");
  });

  test("property: deleted keys are never referenced by a committed row", async () => {
    const outcome = fc.constantFrom<"success" | "duplicate" | BatchMode>(
      "success",
      "duplicate",
      "fk",
      "lost-after",
      "unknown-before",
    );
    await fc.assert(
      fc.asyncProperty(fc.array(outcome, { minLength: 1, maxLength: 6 }), async (outcomes) => {
        const s = setup();
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        // Every "duplicate" step repeats this reading, so its guard fails.
        s.sqlite.exec(`INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight)
                       VALUES (${s.tenants.centers.oneA}, 'operator-1', '${PLATE}', 500)`);
        const rolledBack: string[] = [];
        for (const [i, step] of outcomes.entries()) {
          s.state.mode = step === "success" || step === "duplicate" ? "real" : step;
          const before = putKeys(s).length;
          const weight = step === "duplicate" ? 500 : 1000 + i;
          await send(s, post({ center: s.tenants.centers.oneA, weight }));
          if (step === "duplicate" || step === "fk") rolledBack.push(...putKeys(s).slice(before));
        }
        const referenced = new Set(referencedKeys(s.sqlite));
        const deleted = deletedKeys(s);
        expect(deleted.filter((key) => referenced.has(key))).toEqual([]);
        // Not vacuous: every rolled-back upload was deleted.
        expect(deleted.sort()).toEqual(rolledBack.sort());
      }),
      { numRuns: 40 },
    );
  });
});
