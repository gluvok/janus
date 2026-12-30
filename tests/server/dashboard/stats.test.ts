import type { DatabaseSync } from "node:sqlite";

import fc from "fast-check";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { getDashboardStats } from "@/server/dashboard/stats";

import { openListDb } from "../../list/drizzle-d1";
import { seedTenants } from "../seed-db";

const state = vi.hoisted(() => ({
  db: null as unknown,
  user: null as Record<string, unknown> | null,
  logs: new Map<string, number[]>(),
}));

vi.mock("void", () => ({ defineHandler: (handler: unknown) => handler }));
vi.mock("void/auth", () => ({
  requireAuth: () => {
    if (!state.user) throw Object.assign(new Error("Unauthorized"), { status: 401 });
    return state.user;
  },
}));
vi.mock("void/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("void/db")>()),
  get db() {
    return state.db;
  },
}));
vi.mock("../../../durable-objects/rate-limit", async () => {
  const { slide } = await import("@/server/rate-limit/window");
  return {
    RateLimit: {
      get: (name: string) => ({
        hit: async (points: number, windowMs: number) => {
          const res = slide(state.logs.get(name) ?? [], Date.now(), points, windowMs);
          state.logs.set(name, res.hits);
          return { ok: res.ok, retryAfterMs: res.retryAfterMs };
        },
      }),
    },
  };
});

const { GET } = await import("../../../routes/api/dashboard");

const DAY = "2026-12-10";
const FROM = `${DAY}T00:00:00.000Z`;
const TO = `${DAY}T23:59:59.999Z`;

type Mode = "automatic" | "manual";
interface EntrySpec {
  center: number;
  type: "in" | "out" | "void";
  at: string;
}
interface WeighmentSpec {
  inEntry: number;
  outEntry: number;
  gross: number;
  tare: number;
  type: "inbound" | "outbound" | "void";
  at: string;
}

let sequence = 0;

/** Entries get ids 1..n in order; weighments name them by id. Returns nothing: read it back. */
function insertMode(
  sqlite: DatabaseSync,
  mode: Mode,
  entries: readonly EntrySpec[],
  weighments: readonly WeighmentSpec[],
) {
  const insertEntry =
    mode === "automatic"
      ? sqlite.prepare(
          `INSERT INTO automatic_entries (center_id, vehicle_number, weight, type, idempotency_key, created_at)
           VALUES (?, 'MH12AB1234', 100, ?, ?, ?)`,
        )
      : sqlite.prepare(
          `INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, type, created_at)
           VALUES (?, 'operator-1', 'MH12AB1234', 100, ?, ?)`,
        );
  for (const entry of entries) {
    const key = `019b1c2a-0000-7000-8000-${String(++sequence).padStart(12, "0")}`;
    if (mode === "automatic") insertEntry.run(entry.center, entry.type, key, entry.at);
    else insertEntry.run(entry.center, entry.type, entry.at);
  }
  const insertWeighment = sqlite.prepare(
    `INSERT INTO ${mode}_weighments (in_entry_id, out_entry_id, gross, tare, type, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const w of weighments) {
    insertWeighment.run(w.inEntry, w.outEntry, w.gross, w.tare, w.type, w.at);
  }
}

function open() {
  const { db, sqlite } = openListDb();
  const tenants = seedTenants(sqlite);
  return { db, sqlite, tenants };
}

test("stats on seeded rows equal the hand-computed totals", async () => {
  const { db, sqlite, tenants } = open();
  const { oneA, oneB, two } = tenants.centers;
  // Automatic, factory one: entries 1-8. Void entries and out-of-range days never count.
  insertMode(
    sqlite,
    "automatic",
    [
      { center: oneA, type: "in", at: `${DAY}T01:00:00.000Z` }, // 1: counted in
      { center: oneB, type: "out", at: `${DAY}T02:00:00.000Z` }, // 2: counted out
      { center: oneA, type: "in", at: `${DAY}T03:00:00.000Z` }, // 3: counted in
      { center: oneB, type: "out", at: `${DAY}T04:00:00.000Z` }, // 4: counted out
      { center: oneA, type: "void", at: `${DAY}T05:00:00.000Z` }, // 5: void, left out
      { center: oneA, type: "in", at: "2026-12-09T23:59:59.999Z" }, // 6: a day early
      { center: oneA, type: "out", at: "2026-12-11T00:00:00.000Z" }, // 7: a day late
      { center: two, type: "in", at: `${DAY}T06:00:00.000Z` }, // 8: factory two
    ],
    [
      // inbound 500 net, in range: counted
      {
        inEntry: 1,
        outEntry: 2,
        gross: 900,
        tare: 400,
        type: "inbound",
        at: `${DAY}T02:00:00.000Z`,
      },
      // outbound 70 net, in range: counted
      { inEntry: 3, outEntry: 4, gross: 170, tare: 100, type: "outbound", at: `${FROM}` },
      // void weighment, in range: left out
      { inEntry: 5, outEntry: 6, gross: 800, tare: 100, type: "void", at: `${DAY}T05:00:00.000Z` },
    ],
  );
  // Manual: entries 1-5 (factory one except the last), one weighment in range, one on the edge.
  insertMode(
    sqlite,
    "manual",
    [
      { center: oneA, type: "in", at: `${DAY}T09:00:00.000Z` },
      { center: oneB, type: "out", at: `${DAY}T10:00:00.000Z` },
      { center: oneA, type: "in", at: `${DAY}T11:00:00.000Z` },
      { center: oneB, type: "out", at: `${TO}` },
      { center: two, type: "out", at: `${DAY}T12:00:00.000Z` },
    ],
    [
      { inEntry: 1, outEntry: 2, gross: 1000, tare: 250, type: "inbound", at: `${TO}` },
      {
        inEntry: 3,
        outEntry: 4,
        gross: 300,
        tare: 200,
        type: "outbound",
        at: `${DAY}T12:00:00.000Z`,
      },
    ],
  );

  const stats = await getDashboardStats(db, tenants.factories.one, FROM, TO);

  expect(stats).toEqual({
    automatic: {
      inEntries: 2,
      outEntries: 2,
      inbound: 1,
      outbound: 1,
      inboundNet: 500,
      outboundNet: 70,
    },
    manual: {
      inEntries: 2,
      outEntries: 2,
      inbound: 1,
      outbound: 1,
      inboundNet: 750,
      outboundNet: 100,
    },
    totals: { entries: 8, weighments: 4, net: 1420 },
  });

  // Factory two sees only its own two entries and no weighments.
  expect(await getDashboardStats(db, tenants.factories.two, FROM, TO)).toEqual({
    automatic: {
      inEntries: 1,
      outEntries: 0,
      inbound: 0,
      outbound: 0,
      inboundNet: 0,
      outboundNet: 0,
    },
    manual: { inEntries: 0, outEntries: 1, inbound: 0, outbound: 0, inboundNet: 0, outboundNet: 0 },
    totals: { entries: 2, weighments: 0, net: 0 },
  });
});

test("an empty range answers zeros, not nulls", async () => {
  const { db, tenants } = open();

  const stats = await getDashboardStats(db, tenants.factories.one, FROM, TO);

  const zero = {
    inEntries: 0,
    outEntries: 0,
    inbound: 0,
    outbound: 0,
    inboundNet: 0,
    outboundNet: 0,
  };
  expect(stats).toEqual({
    automatic: zero,
    manual: zero,
    totals: { entries: 0, weighments: 0, net: 0 },
  });
});

test("an offset instant is compared as the same moment in UTC", async () => {
  const { db, sqlite, tenants } = open();
  insertMode(
    sqlite,
    "automatic",
    [
      { center: tenants.centers.oneA, type: "in", at: "2026-12-10T18:29:59.999Z" },
      { center: tenants.centers.oneA, type: "in", at: "2026-12-10T18:30:00.000Z" },
    ],
    [],
  );

  // 2026-12-10 in IST (+05:30) ends at 18:29:59.999Z; the second entry is already the next day.
  const stats = await getDashboardStats(
    db,
    tenants.factories.one,
    "2026-12-10T00:00:00.000+05:30",
    "2026-12-10T23:59:59.999+05:30",
  );

  expect(stats.automatic.inEntries).toBe(1);
});

const MS_DAY = 86_400_000;
const BASE = Date.UTC(2026, 11, 1);
const iso = (ms: number) => new Date(ms).toISOString();

const entrySpec = (centers: number[]) =>
  fc.record({
    center: fc.constantFrom(...centers),
    type: fc.constantFrom("in", "out", "void" as const),
    at: fc.integer({ min: 0, max: 6 * MS_DAY }).map((offset) => iso(BASE + offset)),
  });

const pairSpec = fc.record({
  gross: fc.integer({ min: 1, max: 50_000 }),
  tareShare: fc.integer({ min: 1, max: 100 }),
  type: fc.constantFrom("inbound", "outbound", "void" as const),
  at: fc.integer({ min: 0, max: 6 * MS_DAY }).map((offset) => iso(BASE + offset)),
});

test("oracle: for random entries and weighments the totals equal a JS reduction of the same rows", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(entrySpec([1, 2, 3]), { minLength: 2, maxLength: 24 }),
      fc.array(entrySpec([1, 2, 3]), { minLength: 2, maxLength: 24 }),
      fc.array(pairSpec, { maxLength: 12 }),
      fc.array(pairSpec, { maxLength: 12 }),
      fc.integer({ min: 0, max: 6 * MS_DAY }),
      fc.integer({ min: 0, max: 3 * MS_DAY }),
      async (automatic, manual, automaticPairs, manualPairs, fromOffset, span) => {
        const { db, sqlite, tenants } = open();
        const pairs = (specs: typeof automaticPairs, entryCount: number): WeighmentSpec[] =>
          specs.slice(0, Math.floor(entryCount / 2)).map((spec, i) => ({
            inEntry: 2 * i + 1,
            outEntry: 2 * i + 2,
            gross: spec.gross,
            tare: Math.max(1, Math.floor((spec.gross * spec.tareShare) / 100)),
            type: spec.type,
            at: spec.at,
          }));
        insertMode(sqlite, "automatic", automatic, pairs(automaticPairs, automatic.length));
        insertMode(sqlite, "manual", manual, pairs(manualPairs, manual.length));
        const from = iso(BASE + fromOffset);
        const to = iso(BASE + fromOffset + span);

        const stats = await getDashboardStats(db, tenants.factories.one, from, to);

        // The oracle reads the stored rows back and reduces them in JS.
        const inRange = (at: string) => at >= from && at <= to;
        for (const mode of ["automatic", "manual"] as const) {
          const entryRows = sqlite
            .prepare(
              `SELECT e.type, e.created_at AS at FROM ${mode}_entries e
               JOIN centers c ON c.id = e.center_id WHERE c.factory_id = ?`,
            )
            .all(tenants.factories.one) as { type: string; at: string }[];
          const weighmentRows = sqlite
            .prepare(
              `SELECT w.type, w.net, w.created_at AS at FROM ${mode}_weighments w
               JOIN ${mode}_entries e ON e.id = w.in_entry_id
               JOIN centers c ON c.id = e.center_id WHERE c.factory_id = ?`,
            )
            .all(tenants.factories.one) as { type: string; net: number; at: string }[];
          const live = entryRows.filter((row) => inRange(row.at));
          const liveW = weighmentRows.filter((row) => inRange(row.at));
          const net = (type: string) =>
            liveW.filter((row) => row.type === type).reduce((sum, row) => sum + row.net, 0);
          expect(stats[mode]).toEqual({
            inEntries: live.filter((row) => row.type === "in").length,
            outEntries: live.filter((row) => row.type === "out").length,
            inbound: liveW.filter((row) => row.type === "inbound").length,
            outbound: liveW.filter((row) => row.type === "outbound").length,
            inboundNet: net("inbound"),
            outboundNet: net("outbound"),
          });
        }
        const sum = (pick: (mode: "automatic" | "manual") => number) =>
          pick("automatic") + pick("manual");
        expect(stats.totals).toEqual({
          entries: sum((m) => stats[m].inEntries + stats[m].outEntries),
          weighments: sum((m) => stats[m].inbound + stats[m].outbound),
          net: sum((m) => stats[m].inboundNet + stats[m].outboundNet),
        });
      },
    ),
    { numRuns: 30 },
  );
});

// ---- GET /api/dashboard -------------------------------------------------------------------

const admin = {
  id: "admin-1",
  name: "User admin-1",
  username: "admin-1",
  role: "admin",
  factoryId: 1,
};
const operator = { ...admin, id: "operator-1", role: "operator" };

// Void serializes a plain object a handler returns; a Response (an error) is passed on as is.
const get = async (query: string) => {
  const result = await GET({
    req: { url: `http://localhost/api/dashboard${query}`, raw: new Request("http://localhost/") },
  } as never);
  return result instanceof Response ? result : Response.json(result);
};

const range = (from: string, to: string) => `?${new URLSearchParams({ from, to })}`;

beforeEach(() => {
  const { db, sqlite, tenants } = open();
  insertMode(
    sqlite,
    "automatic",
    [
      { center: tenants.centers.oneA, type: "in", at: `${DAY}T01:00:00.000Z` },
      { center: tenants.centers.two, type: "in", at: `${DAY}T01:00:00.000Z` },
    ],
    [],
  );
  state.db = db;
  state.user = admin;
  state.logs = new Map();
});

afterEach(() => {
  vi.restoreAllMocks();
});

test("GET answers { data } with the session factory's stats", async () => {
  const res = await get(range(FROM, TO));

  expect(res.status).toBe(200);
  const { data } = (await res.json()) as { data: { automatic: unknown; totals: unknown } };
  expect(data.automatic).toEqual({
    inEntries: 1,
    outEntries: 0,
    inbound: 0,
    outbound: 0,
    inboundNet: 0,
    outboundNet: 0,
  });
  expect(data.totals).toEqual({ entries: 1, weighments: 0, net: 0 });
});

test("every role reads the dashboard, and the factory comes from the session", async () => {
  state.user = { ...operator, factoryId: 2 };

  const res = await get(range(FROM, TO));

  expect(res.status).toBe(200);
  const { data } = (await res.json()) as { data: { totals: { entries: number } } };
  expect(data.totals.entries).toBe(1);
});

test("from after to is a 400 with the range message", async () => {
  const res = await get(range(TO, FROM));

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: "Start of range must be before the end." });
});

test("a missing or malformed bound is a 400", async () => {
  expect(await (await get("")).json()).toEqual({ error: "Invalid start of range." });
  const bad = await get(range(FROM, "tomorrow"));
  expect(bad.status).toBe(400);
  expect(await bad.json()).toEqual({ error: "Invalid end of range." });
});

test("no session is a 401", async () => {
  state.user = null;

  expect((await get(range(FROM, TO))).status).toBe(401);
});

test("the eleventh read in a minute is a 429", async () => {
  for (let i = 0; i < 10; i++) expect((await get(range(FROM, TO))).status).toBe(200);

  const res = await get(range(FROM, TO));

  expect(res.status).toBe(429);
});
