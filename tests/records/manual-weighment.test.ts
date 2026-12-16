import fc from "fast-check";
import { afterEach, describe, expect, test, vi } from "vitest";

import { isStaleGuardError } from "@/server/db/guarded-batch";
import { toErrorResponse } from "@/server/http/errors";
import type { SessionUser } from "@/server/http/with-user";
import {
  checkManualWeighment,
  createManualWeighment,
  insertManualWeighment,
} from "@/server/records/manual-weighment";

import { asD1, openDb } from "../device-ingest/sqlite-d1";
import { seedTenants } from "../server/seed-db";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const PLATE = "MH12AB1234";

afterEach(() => {
  vi.restoreAllMocks();
});

type BatchMode = "real" | "unknown-before" | "center-moved";

/** Shim D1 whose batch can fail before running, or run after the center moved factory. */
function setup() {
  const sqlite = openDb();
  const tenants = seedTenants(sqlite);
  const base = asD1(sqlite);
  const state = { mode: "real" as BatchMode, failPutAt: -1 };
  const db = {
    prepare: base.prepare.bind(base),
    batch: async (statements: D1PreparedStatement[]) => {
      if (state.mode === "unknown-before") throw new Error("network lost");
      if (state.mode === "center-moved") {
        sqlite.exec(`UPDATE centers SET factory_id = ${tenants.factories.two}
                     WHERE id = ${tenants.centers.oneB}`);
      }
      return base.batch(statements);
    },
  } as unknown as D1Database;
  const put = vi.fn(async (_key: string) => {
    if (put.mock.calls.length - 1 === state.failPutAt) throw new Error("r2 down");
    return null;
  });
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

function post(fields: { inCenter: number; outCenter: number; inPhotos?: number }) {
  const body = new FormData();
  body.set("vehicle_number", PLATE);
  body.set("in_center_id", String(fields.inCenter));
  body.set("out_center_id", String(fields.outCenter));
  body.set("in_weight", "12000");
  body.set("out_weight", "8000");
  const photo = () => new File([JPEG], "p.jpg", { type: "image/jpeg" });
  for (let i = 0; i < (fields.inPhotos ?? 1); i++) body.append("in_images", photo());
  body.append("out_images", photo());
  return new Request("http://localhost/api/weighments/manual", { method: "POST", body });
}

async function send(s: Setup, request: Request) {
  const res = await createManualWeighment(
    request,
    { db: s.db, storage: s.storage as never },
    s.operator,
  ).catch(toErrorResponse);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const putKeys = (s: Setup) => s.storage.put.mock.calls.map(([key]) => key);
const count = (s: Setup, table: string) =>
  (s.sqlite.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;

const insertParams = (s: Setup, inWeight: number, outWeight: number) => ({
  factoryId: s.tenants.factories.one,
  creatorId: s.operator.id,
  vehicleNumber: PLATE,
  inCenterId: s.tenants.centers.oneA,
  outCenterId: s.tenants.centers.oneB,
  inWeight,
  outWeight,
  inImages: ["1/in.jpg"],
  outImages: ["1/out.jpg"],
});

describe("checkManualWeighment (pre-read)", () => {
  test.each(["in", "out"] as const)(
    "another factory's %s center is 400 Center not found.",
    async (side) => {
      const s = setup();
      const { oneA, two } = s.tenants.centers;
      await expect(
        checkManualWeighment(s.db, s.tenants.factories.one, {
          inCenterId: side === "in" ? two : oneA,
          outCenterId: side === "out" ? two : oneA,
          inWeight: 10,
          outWeight: 5,
        }),
      ).rejects.toMatchObject({ status: 400, message: "Center not found." });
    },
  );

  test("a weight that rounds below 1 kg is 400", async () => {
    const s = setup();
    await expect(
      checkManualWeighment(s.db, s.tenants.factories.one, {
        inCenterId: s.tenants.centers.oneA,
        outCenterId: s.tenants.centers.oneA,
        inWeight: 10,
        outWeight: 0.4,
      }),
    ).rejects.toMatchObject({ status: 400, message: "Weight must be at least 1 kg." });
  });

  test("the same center on both sides passes and the weights are whole kg", async () => {
    const s = setup();
    const weights = await checkManualWeighment(s.db, s.tenants.factories.one, {
      inCenterId: s.tenants.centers.oneA,
      outCenterId: s.tenants.centers.oneA,
      inWeight: 1234.5,
      outWeight: 99.4,
    });
    expect(weights).toEqual({ inWeight: 1235, outWeight: 99 });
  });
});

describe("insertManualWeighment (guarded batch)", () => {
  test("equal weights give a void weighment and void entries", async () => {
    const s = setup();
    const data = await insertManualWeighment(s.db, insertParams(s, 5000, 5000));
    expect(data).toEqual({ weighment_id: 1, in_entry_id: 1, out_entry_id: 2 });
    expect(s.sqlite.prepare("SELECT gross, tare, net, type FROM manual_weighments").all()).toEqual([
      { gross: 5000, tare: 5000, net: 0, type: "void" },
    ]);
    expect(s.sqlite.prepare("SELECT id, type FROM manual_entries ORDER BY id").all()).toEqual([
      { id: 1, type: "void" },
      { id: 2, type: "void" },
    ]);
  });

  test("an earlier entry of the plate leaves the pair on the two new entries", async () => {
    const s = setup();
    s.sqlite.exec(`INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight)
                   VALUES (${s.tenants.centers.oneA}, 'manager-1', '${PLATE}', 700)`);
    const data = await insertManualWeighment(s.db, insertParams(s, 8000, 12000));
    expect(data).toEqual({ weighment_id: 1, in_entry_id: 2, out_entry_id: 3 });
    const entries = s.sqlite
      .prepare("SELECT id, type, center_id, weight, images FROM manual_entries ORDER BY id")
      .all();
    expect(entries).toEqual([
      { id: 1, type: "in", center_id: s.tenants.centers.oneA, weight: 700, images: "[]" },
      {
        id: 2,
        type: "in",
        center_id: s.tenants.centers.oneA,
        weight: 8000,
        images: '["1/in.jpg"]',
      },
      {
        id: 3,
        type: "out",
        center_id: s.tenants.centers.oneB,
        weight: 12000,
        images: '["1/out.jpg"]',
      },
    ]);
    expect(s.sqlite.prepare("SELECT gross, tare, type FROM manual_weighments").get()).toEqual({
      gross: 12000,
      tare: 8000,
      type: "outbound",
    });
  });

  test("another factory's center fails the guard and writes nothing", async () => {
    const s = setup();
    const err = await insertManualWeighment(s.db, {
      ...insertParams(s, 9000, 3000),
      outCenterId: s.tenants.centers.two,
    }).catch((error: unknown) => error);
    expect(isStaleGuardError(err)).toBe(true);
    expect(count(s, "manual_entries")).toBe(0);
    expect(count(s, "manual_weighments")).toBe(0);
  });

  test("property: gross = max, tare = min, void exactly when the weights are equal", async () => {
    const weight = fc.integer({ min: 1, max: 99_999_999 });
    await fc.assert(
      fc.asyncProperty(weight, weight, fc.boolean(), async (a, b, equal) => {
        const s = setup();
        const outWeight = equal ? a : b;
        await insertManualWeighment(s.db, insertParams(s, a, outWeight));
        const row = s.sqlite.prepare("SELECT gross, tare, type FROM manual_weighments").get();
        const expectedType = a === outWeight ? "void" : a > outWeight ? "inbound" : "outbound";
        expect(row).toEqual({
          gross: Math.max(a, outWeight),
          tare: Math.min(a, outWeight),
          type: expectedType,
        });
        const types = s.sqlite.prepare("SELECT type FROM manual_entries ORDER BY id").all();
        expect(types.map((r) => r.type)).toEqual(
          expectedType === "void" ? ["void", "void"] : ["in", "out"],
        );
      }),
      { numRuns: 40 },
    );
  });
});

describe("createManualWeighment", () => {
  test("in and out photos are uploaded and stored on their own entries: 201", async () => {
    const s = setup();
    const res = await send(
      s,
      post({ inCenter: s.tenants.centers.oneA, outCenter: s.tenants.centers.oneB, inPhotos: 2 }),
    );
    expect(res).toEqual({
      status: 201,
      body: {
        data: { weighment_id: 1, in_entry_id: 1, out_entry_id: 2 },
        message: "Manual weighment recorded successfully.",
      },
    });
    const [in1, in2, out] = putKeys(s);
    const images = s.sqlite.prepare("SELECT images FROM manual_entries ORDER BY id").all();
    expect(images.map((r) => JSON.parse(String(r.images)) as string[])).toEqual([
      [in1, in2],
      [out],
    ]);
    expect(in1?.startsWith(`${s.tenants.factories.one}/`)).toBe(true);
  });

  test("another factory's center is 400 and nothing is uploaded", async () => {
    const s = setup();
    const res = await send(
      s,
      post({ inCenter: s.tenants.centers.oneA, outCenter: s.tenants.centers.two }),
    );
    expect(res).toEqual({ status: 400, body: { error: "Center not found." } });
    expect(s.storage.put).not.toHaveBeenCalled();
  });

  test("a bad out photo is 400 and no in photo is uploaded", async () => {
    const s = setup();
    const request = post({ inCenter: s.tenants.centers.oneA, outCenter: s.tenants.centers.oneB });
    const body = await request.formData();
    body.set(
      "out_images",
      new File([new Uint8Array([0x89, 0x50])], "p.jpg", { type: "image/jpeg" }),
    );
    const res = await send(s, new Request(request.url, { method: "POST", body }));
    expect(res).toEqual({
      status: 400,
      body: { error: "Photo content does not match its file type." },
    });
    expect(s.storage.put).not.toHaveBeenCalled();
  });

  test("equal in and out weights are 400 with the schema text", async () => {
    const s = setup();
    const request = post({ inCenter: s.tenants.centers.oneA, outCenter: s.tenants.centers.oneB });
    const body = await request.formData();
    body.set("out_weight", "12000");
    const res = await send(s, new Request(request.url, { method: "POST", body }));
    expect(res).toEqual({ status: 400, body: { error: "In and out weights must differ." } });
  });

  test("a center moved out between pre-read and batch: guard 400, uploaded keys deleted", async () => {
    const s = setup();
    s.state.mode = "center-moved";
    const res = await send(
      s,
      post({ inCenter: s.tenants.centers.oneA, outCenter: s.tenants.centers.oneB }),
    );
    expect(res).toEqual({ status: 400, body: { error: "Center not found." } });
    expect(s.storage.delete).toHaveBeenCalledWith(putKeys(s));
    expect(putKeys(s)).toHaveLength(2);
    expect(count(s, "manual_entries")).toBe(0);
  });

  test("an unknown batch error is 500: no photo is deleted and the orphan keys are logged", async () => {
    const s = setup();
    s.state.mode = "unknown-before";
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await send(
      s,
      post({ inCenter: s.tenants.centers.oneA, outCenter: s.tenants.centers.oneB }),
    );
    expect(res).toEqual({ status: 500, body: { error: "Internal Server Error" } });
    expect(s.storage.delete).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith("weighments/manual: cleanup skipped", { keys: putKeys(s) });
    expect(JSON.stringify(res.body)).not.toContain("network lost");
  });

  test("an out upload failure deletes the in photos and writes nothing", async () => {
    const s = setup();
    s.state.failPutAt = 1;
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await send(
      s,
      post({ inCenter: s.tenants.centers.oneA, outCenter: s.tenants.centers.oneB }),
    );
    expect(res.status).toBe(500);
    expect(s.storage.delete).toHaveBeenCalledWith([putKeys(s)[0]]);
    expect(count(s, "manual_entries")).toBe(0);
  });
});
