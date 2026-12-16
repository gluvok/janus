// GET and PATCH /api/entries/automatic and /api/weighments/automatic: the lists, and the route
// half of the migration's tests/plate-correction.test.ts (role policy, text mapping, plate_edited).
import type { CloudContext } from "void";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { decideCorrection } from "@/server/records/plate-correction";

import * as entriesRoute from "../../routes/api/entries/automatic";
import * as weighmentsRoute from "../../routes/api/weighments/automatic";
import { asD1 } from "../device-ingest/sqlite-d1";
import { openListDb } from "../list/drizzle-d1";
import { seedTenants, type SeededTenants } from "../server/seed-db";

const state = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  d1: null as unknown,
  db: null as unknown,
}));

vi.mock("void/auth", () => ({
  requireAuth: () => {
    if (!state.user) throw Object.assign(new Error("Unauthorized"), { status: 401 });
    return state.user;
  },
}));
vi.mock("../../durable-objects/rate-limit", () => ({
  RateLimit: { get: () => ({ hit: async () => ({ ok: true, retryAfterMs: 0 }) }) },
}));
vi.mock("cloudflare:workers", () => ({
  env: {
    get DB() {
      return state.d1;
    },
  },
}));
vi.mock("void/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("void/db")>()),
  get db() {
    return state.db;
  },
}));
vi.mock("void/storage", () => ({ storage: {} }));

const PLATE_A = "MH12AB1234";
const PLATE_B = "KA01CD5678";
const PLATE_C = "DL03EF9012";
const REASON = "Misread plate";
const UPDATED = "Vehicle number updated successfully.";

let tenants: SeededTenants;
let sqlite: ReturnType<typeof openListDb>["sqlite"];
let keySeq = 0;

function sessionAs(id: string, role: string, factoryId = tenants.factories.one) {
  state.user = { id, name: `User ${id}`, username: id, role, factoryId };
}

function entry(center: number, plate: string, weight: number, type = "in") {
  const key = `019b1c2a-0000-7000-8000-${String(++keySeq).padStart(12, "0")}`;
  return Number(
    sqlite
      .prepare(
        `INSERT INTO automatic_entries (center_id, vehicle_number, weight, type, idempotency_key, created_at)
         VALUES (?, ?, ?, ?, ?, '2026-12-14T10:00:00.000Z')`,
      )
      .run(center, plate, weight, type, key).lastInsertRowid,
  );
}

/** A paired in (heavier) / out entry at `center` and their weighment id. */
function pair(center: number, plate: string) {
  const inId = entry(center, plate, 2000, "in");
  const outId = entry(center, plate, 1000, "out");
  return Number(
    sqlite
      .prepare(
        `INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type)
         VALUES (?, ?, 2000, 1000, 'inbound')`,
      )
      .run(inId, outId).lastInsertRowid,
  );
}

/** Every row of the tables a correction writes, to prove a refusal changed nothing. */
const snapshot = () =>
  ["automatic_entries", "automatic_weighments", "automatic_changelogs"].map((table) =>
    sqlite.prepare(`SELECT * FROM ${table} ORDER BY id`).all(),
  );

beforeEach(() => {
  const opened = openListDb();
  sqlite = opened.sqlite;
  tenants = seedTenants(sqlite);
  state.d1 = asD1(sqlite);
  state.db = opened.db;
  sessionAs("operator-1", "operator");
});

type Handler = (c: CloudContext) => unknown;

async function call(handler: Handler, request: Request) {
  const res = (await handler({ req: { raw: request, url: request.url } } as CloudContext)) as
    | Response
    | Record<string, unknown>;
  if (!(res instanceof Response)) return { status: 200, body: res };
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const ROUTES = {
  entries: { handlers: entriesRoute, url: "http://localhost/api/entries/automatic" },
  weighments: { handlers: weighmentsRoute, url: "http://localhost/api/weighments/automatic" },
} as const;
type Target = keyof typeof ROUTES;

const patch = (target: Target, body: unknown) =>
  call(
    ROUTES[target].handlers.PATCH,
    new Request(ROUTES[target].url, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

const list = async (target: Target) => {
  const res = await call(ROUTES[target].handlers.GET, new Request(ROUTES[target].url));
  expect(res.status).toBe(200);
  return res.body.data as { id: number; factory_id: number; plate_edited: boolean }[];
};

const correction = (id: number, vehicle_number = PLATE_B) => ({
  id,
  vehicle_number,
  reason: REASON,
});

describe("GET", () => {
  test.each(["entries", "weighments"] as const)(
    "%s: only the session factory's rows",
    async (target) => {
      pair(tenants.centers.oneA, PLATE_A);
      pair(tenants.centers.two, PLATE_A);
      const one = await list(target);
      expect(one.length).toBe(target === "entries" ? 2 : 1);
      expect(one.every((row) => row.factory_id === tenants.factories.one)).toBe(true);
      sessionAs("admin-2", "admin", tenants.factories.two);
      const two = await list(target);
      expect(two.map((row) => row.factory_id)).toEqual(
        target === "entries"
          ? [tenants.factories.two, tenants.factories.two]
          : [tenants.factories.two],
      );
    },
  );

  test("no session is 401", async () => {
    state.user = null;
    expect(await call(ROUTES.entries.handlers.GET, new Request(ROUTES.entries.url))).toEqual({
      status: 401,
      body: { error: "Unauthorized" },
    });
  });
});

describe("PATCH /api/entries/automatic", () => {
  test("corrects a lone entry: 200 with the weighment ids, then the list shows plate_edited", async () => {
    const id = entry(tenants.centers.oneA, PLATE_A, 1500);
    expect(await patch("entries", correction(id))).toEqual({
      status: 200,
      body: { data: { weighment_ids: [] }, message: UPDATED },
    });
    const row = (await list("entries")).find((r) => r.id === id);
    expect(row).toMatchObject({ vehicle_number: PLATE_B, plate_edited: true });
  });

  test("role policy: operator once, admin again", async () => {
    const id = entry(tenants.centers.oneA, PLATE_A, 1500);
    expect((await patch("entries", correction(id))).status).toBe(200);
    expect(await patch("entries", correction(id, PLATE_C))).toEqual({
      status: 409,
      body: {
        error: "Plate has already been edited once. Only an administrator can update it again.",
      },
    });
    sessionAs("admin-1", "admin");
    expect((await patch("entries", correction(id, PLATE_C))).status).toBe(200);
  });

  test("text mapping: not found, voided, unchanged, invalid body", async () => {
    const id = entry(tenants.centers.oneA, PLATE_A, 1500);
    const voided = entry(tenants.centers.oneA, PLATE_A, 1600, "void");
    const before = snapshot();
    expect(await patch("entries", correction(9999))).toEqual({
      status: 404,
      body: { error: "Entry not found." },
    });
    expect(await patch("entries", correction(voided))).toEqual({
      status: 409,
      body: { error: "Cannot correct plate on a voided record." },
    });
    expect(await patch("entries", correction(id, PLATE_A))).toEqual({
      status: 409,
      body: { error: "The record already has this vehicle number." },
    });
    expect(await patch("entries", correction(id, "NO_PLATE_DETECTED"))).toEqual({
      status: 400,
      body: { error: "Invalid Indian vehicle registration number format." },
    });
    expect(await patch("entries", correction(0))).toEqual({
      status: 400,
      body: { error: "Record ID must be a positive 32-bit integer." },
    });
    expect(snapshot()).toEqual(before);
  });

  test("another factory's entry is 404 and changes nothing", async () => {
    sessionAs("admin-1", "admin");
    const lone = entry(tenants.centers.two, PLATE_A, 1500);
    const weighment = pair(tenants.centers.two, PLATE_A);
    const paired = sqlite
      .prepare("SELECT in_entry_id AS id FROM automatic_weighments WHERE id = ?")
      .get(weighment) as { id: number };
    const before = snapshot();
    for (const id of [lone, paired.id]) {
      expect(await patch("entries", correction(id))).toEqual({
        status: 404,
        body: { error: "Entry not found." },
      });
    }
    expect(snapshot()).toEqual(before);
  });
});

describe("PATCH /api/weighments/automatic", () => {
  test("corrects both entries: 200, then both lists show plate_edited (F6)", async () => {
    sessionAs("manager-1", "manager");
    const id = pair(tenants.centers.oneA, PLATE_A);
    expect(await patch("weighments", correction(id))).toEqual({
      status: 200,
      body: { data: null, message: UPDATED },
    });
    const weighments = await list("weighments");
    expect(weighments).toEqual([
      expect.objectContaining({ id, vehicle_number: PLATE_B, plate_edited: true }),
    ]);
    expect((await list("entries")).map((row) => row.plate_edited)).toEqual([true, true]);
    expect(await patch("weighments", correction(id, PLATE_C))).toEqual({
      status: 409,
      body: {
        error: "Plate has already been edited once. Only an administrator can update it again.",
      },
    });
  });

  test("text mapping: not found and voided", async () => {
    const id = pair(tenants.centers.oneA, PLATE_A);
    sqlite.prepare("UPDATE automatic_weighments SET type = 'void' WHERE id = ?").run(id);
    expect(await patch("weighments", correction(9999))).toEqual({
      status: 404,
      body: { error: "Weighment not found." },
    });
    expect(await patch("weighments", correction(id))).toEqual({
      status: 409,
      body: { error: "Cannot correct plate on a voided weighment." },
    });
  });

  test("another factory's weighment is 404 and changes nothing", async () => {
    sessionAs("admin-1", "admin");
    const id = pair(tenants.centers.two, PLATE_A);
    const before = snapshot();
    expect(await patch("weighments", correction(id))).toEqual({
      status: 404,
      body: { error: "Weighment not found." },
    });
    expect(snapshot()).toEqual(before);
  });
});

describe("policy gate", () => {
  test.each(["entries", "weighments"] as const)(
    "%s: a role without a plate-edit policy is 403 before the body is read",
    async (target) => {
      sessionAs("viewer-1", "viewer");
      const before = snapshot();
      expect(await patch(target, { id: "not a number" })).toEqual({
        status: 403,
        body: { error: "Forbidden" },
      });
      expect(snapshot()).toEqual(before);
    },
  );

  test("decideCorrection refuses any policy other than once or multiple", () => {
    const snap = {
      target: "entries" as const,
      record: { voided: false, edited: false, plates: [PLATE_A] },
      vehicleNumber: PLATE_B,
    };
    for (const policy of [undefined, "none", "admin"]) {
      expect(decideCorrection(snap, policy as never)).toMatchObject({
        status: 403,
        message: "Forbidden",
      });
    }
    expect(decideCorrection(snap, "multiple")).toBeNull();
  });

  test("no session is 401", async () => {
    state.user = null;
    expect(await patch("weighments", correction(1))).toEqual({
      status: 401,
      body: { error: "Unauthorized" },
    });
  });
});
