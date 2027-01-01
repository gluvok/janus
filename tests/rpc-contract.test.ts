import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { rpcError } from "../lib/api/errors.ts";
import {
  entryResultSchema,
  manualWeighmentResultSchema,
  plateCorrectionResultSchema,
} from "../lib/api/rpc-results.ts";
import { handleAutomaticPlateCorrection } from "../lib/api/plate-correction.ts";
import { handleVoidRecord } from "../lib/api/void-service.ts";
import { dashboardStatsSchema } from "../lib/schemas/dashboard.ts";
import { supabase } from "../lib/supabase.ts";
import {
  correctEntryPlate,
  correctWeighmentPlate,
  createDatabase,
  createFactory,
  uploadReading,
  type TestFactory,
} from "./helpers/database.ts";
import { ADMIN_PASSWORD, adminPanelRequest, freshIp } from "./helpers/requests.ts";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

/** Ties what the routes expect of the database functions to schema/07_functions.sql itself. */

vi.mock("@/lib/supabase", () => ({ supabase: { rpc: vi.fn() } }));
vi.mock("@/lib/api/errors", async (importOriginal) => {
  const errors = await importOriginal<typeof import("../lib/api/errors.ts")>();
  return { ...errors, rpcError: vi.fn(errors.rpcError) };
});
vi.mock("@/lib/api/r2", () => ({
  r2: { send: async () => ({}) },
  R2_BUCKET: "mesto-photos",
  R2_PUBLIC_URL: "https://photos.example.com",
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/auth/index.ts")>()),
  authenticateCenter: async () => ({ id: 3, factory_id: 7 }),
  getAuthSession: async () => ({ user: sampleUser, factory: sampleFactory }),
}));

const { POST: postAutomaticEntry } = await import("../app/api/entries/automatic/route.ts");
const { POST: postManualEntry } = await import("../app/api/entries/manual/route.ts");
const { POST: postManualWeighment } = await import("../app/api/weighments/manual/route.ts");
const { POST: demoteAdmin } = await import("../app/api/admin/factories/admins/demote/route.ts");

const PLATE = "OD02AB1234";
const admin = { user: { ...sampleUser, role: "admin" as const }, factory: sampleFactory };

const jsonRequest = (body: unknown) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const formRequest = (fields: Record<string, string>) => {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  return new Request("http://mesto.example/api", {
    method: "POST",
    headers: {
      host: "mesto.example",
      origin: "http://mesto.example",
      "x-forwarded-for": freshIp(),
      "idempotency-key": "01936f8e-7b2a-7c3d-8e4f-5a6b7c8d9e0f",
    },
    body,
  });
};

const correct = (target: "entries" | "weighments") =>
  handleAutomaticPlateCorrection(
    jsonRequest({ id: 7, vehicle_number: PLATE, reason: "Misread plate" }),
    admin,
    target,
  );
const voidRecord = (target: "entries" | "weighments") =>
  handleVoidRecord(jsonRequest({ id: 7, reason: "Test reading" }), admin, target, "automatic");

test.each([
  ["correcting an entry's plate", () => correct("entries")],
  ["correcting a weighment's plate", () => correct("weighments")],
  ["voiding an entry", () => voidRecord("entries")],
  ["voiding a weighment", () => voidRecord("weighments")],
  ["a device upload", () => postAutomaticEntry(formRequest({ weight: "100" }))],
  [
    "a manual entry",
    () => postManualEntry(formRequest({ vehicle_number: PLATE, center_id: "3", weight: "100" })),
  ],
  [
    "a manual weighment",
    () =>
      postManualWeighment(
        formRequest({
          vehicle_number: PLATE,
          in_center_id: "3",
          out_center_id: "3",
          in_weight: "200",
          out_weight: "100",
        }),
      ),
  ],
  [
    "demoting an admin",
    () => {
      vi.stubEnv("ADMIN_PANEL_PASSWORD", ADMIN_PASSWORD);
      return demoteAdmin(adminPanelRequest("POST", "factories", { factory_id: 9, user_id: 1 }));
    },
  ],
])("every refusal handled when %s is one the database can raise", async (_, send) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(rpcError).mockClear();
  vi.mocked(supabase.rpc).mockResolvedValue({
    data: null,
    error: { message: "anything else", code: "P0001" },
  } as never);
  await Promise.resolve(send()).catch(() => {});

  const functions = readFileSync(new URL("../schema/07_functions.sql", import.meta.url), "utf8");
  const raised = [...functions.matchAll(/RAISE EXCEPTION '([^']+)'/g)].map(([, text]) => text);
  expect(rpcError).toHaveBeenCalledTimes(1);
  for (const [match] of vi.mocked(rpcError).mock.calls[0][1]) {
    expect(
      raised.some((text) => text.includes(match)),
      match,
    ).toBe(true);
  }
});

let db: PGlite;
let factory: TestFactory;

beforeAll(async () => {
  db = await createDatabase();
}, 60_000);
afterAll(() => db.close());
beforeEach(async () => {
  factory = await createFactory(db, `Factory ${Math.random().toString(36).slice(2)}`);
});

async function call(expression: string, params: unknown[]): Promise<unknown> {
  const { rows } = await db.query<{ result: unknown }>(`SELECT ${expression} AS result`, params);
  return rows[0].result;
}

test("each database function returns what its result schema describes", async () => {
  const [center] = factory.centerIds;
  const reading = await uploadReading(db, factory, PLATE, 9000, 3);
  expect(entryResultSchema.parse(reading)).toEqual(reading);
  const paired = await uploadReading(db, factory, PLATE, 4000, 2);
  expect(entryResultSchema.parse(paired)).toEqual(paired);

  const { rows } = await db.query<{ key: string }>(
    "SELECT idempotency_key AS key FROM automatic_entries WHERE id = $1",
    [reading.entry_id],
  );
  const replay = await call("automatic_entry_replay($1, $2)", [rows[0].key, center]);
  expect(entryResultSchema.parse(replay)).toEqual(replay);

  const kept = await correctWeighmentPlate(
    db,
    factory,
    paired.weighment_id as number,
    "OD02AB8888",
  );
  expect(plateCorrectionResultSchema.parse(kept)).toEqual(kept);

  const correction = await correctEntryPlate(db, factory, paired.entry_id, "OD02AB9999");
  expect(plateCorrectionResultSchema.parse(correction)).toEqual(correction);
  expect(correction.split_weighment_ids).toHaveLength(1);

  const entry = await call(
    "create_manual_entry(p_factory_id => $1, p_creator_id => $2, p_center_id => $3, p_vehicle_number => $4, p_weight => 9000, p_images => '{}')",
    [factory.id, factory.adminId, center, PLATE],
  );
  expect(entryResultSchema.parse(entry)).toEqual(entry);

  const weighment = await call(
    "create_manual_weighment(p_factory_id => $1, p_creator_id => $2, p_vehicle_number => $3, p_in_center_id => $4, p_out_center_id => $4, p_in_weight => 9000, p_out_weight => 4000, p_in_images => '{}', p_out_images => '{}')",
    [factory.id, factory.adminId, "OD02AB5555", center],
  );
  expect(manualWeighmentResultSchema.parse(weighment)).toEqual(weighment);
  const refused = await call(
    "create_manual_weighment(p_factory_id => $1, p_creator_id => $2, p_vehicle_number => $3, p_in_center_id => $4, p_out_center_id => $4, p_in_weight => 9000, p_out_weight => 4000, p_in_images => '{}', p_out_images => '{}')",
    [factory.id, factory.adminId, PLATE, center],
  );
  expect(manualWeighmentResultSchema.parse(refused)).toEqual(refused);
  expect(refused).toEqual({ open_entry_id: (entry as { entry_id: number }).entry_id });

  const stats = await call(
    "get_dashboard_stats($1, now() - interval '1 day', now() + interval '1 day')",
    [factory.id],
  );
  expect(dashboardStatsSchema.parse(stats)).toEqual(stats);
});
