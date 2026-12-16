import type { DatabaseSync } from "node:sqlite";

import type { CloudContext } from "void";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST as voidAutomaticEntry } from "../../routes/api/entries/automatic/void";
import { POST as voidManualEntry } from "../../routes/api/entries/manual/void";
import { POST as voidAutomaticWeighment } from "../../routes/api/weighments/automatic/void";
import { POST as voidManualWeighment } from "../../routes/api/weighments/manual/void";
import { asD1, openDb } from "../device-ingest/sqlite-d1";
import { seedTenants, type SeededTenants } from "../server/seed-db";

const bindings = vi.hoisted(() => ({ env: { DB: undefined as unknown as D1Database } }));
const auth = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }));

vi.mock("cloudflare:workers", () => bindings);

// requireAuth as void/auth defines it: the user, or a thrown 401.
vi.mock("void/auth", () => ({
  requireAuth: () => {
    if (!auth.user) throw Object.assign(new Error("Unauthorized"), { status: 401 });
    return auth.user;
  },
}));

// The rate-limit Durable Object always allows; enforce.ts stays real.
vi.mock("../../durable-objects/rate-limit", () => ({
  RateLimit: { get: () => ({ hit: async () => ({ ok: true, retryAfterMs: 0 }) }) },
}));

type Handler = (c: CloudContext) => unknown;

const ROUTES = [
  { name: "entries/automatic", post: voidAutomaticEntry, mode: "automatic", target: "entries" },
  { name: "entries/manual", post: voidManualEntry, mode: "manual", target: "entries" },
  {
    name: "weighments/automatic",
    post: voidAutomaticWeighment,
    mode: "automatic",
    target: "weighments",
  },
  { name: "weighments/manual", post: voidManualWeighment, mode: "manual", target: "weighments" },
] as const;

const REASON = "Wrong vehicle on the scale";

let db: DatabaseSync;
let seeded: SeededTenants;

function sessionAs(id: string, role: string, factoryId: number) {
  auth.user = { id, name: `User ${id}`, username: id, role, factoryId };
}

/** One in/out pair and its weighment in `mode` at `centerId`. */
function addRecords(mode: "automatic" | "manual", centerId: number) {
  const entry = (type: string, n: number) =>
    mode === "automatic"
      ? db
          .prepare(
            `INSERT INTO automatic_entries (center_id, vehicle_number, weight, type, idempotency_key, created_at)
             VALUES (?, 'MH12AB1234', ?, ?, ?, '2030-01-01T00:00:00.000Z')`,
          )
          .run(centerId, 1000 * n, type, `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`)
      : db
          .prepare(
            `INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, type)
             VALUES (?, 'operator-1', 'MH12AB1234', ?, ?)`,
          )
          .run(centerId, 1000 * n, type);
  const base = centerId * 10;
  const inId = Number(entry("in", base + 2).lastInsertRowid);
  const outId = Number(entry("out", base + 1).lastInsertRowid);
  const loneId = Number(entry("in", base + 3).lastInsertRowid);
  const weighmentId = Number(
    db
      .prepare(
        `INSERT INTO ${mode}_weighments (in_entry_id, out_entry_id, gross, tare, type) VALUES (?, ?, 2000, 1000, 'inbound')`,
      )
      .run(inId, outId).lastInsertRowid,
  );
  return { entries: loneId, weighments: weighmentId };
}

async function call(post: unknown, body: unknown) {
  const raw = new Request("http://janus.test/api/void", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await (post as Handler)({ req: { raw } } as unknown as CloudContext);
  return result instanceof Response
    ? { status: result.status, body: await result.json() }
    : { status: 200, body: result };
}

const changelogs = (mode: string) =>
  (db.prepare(`SELECT count(*) AS n FROM ${mode}_changelogs`).get() as { n: number }).n;

const recordType = (mode: string, target: string, id: number) =>
  (db.prepare(`SELECT type FROM ${mode}_${target} WHERE id = ?`).get(id) as { type: string }).type;

beforeEach(() => {
  db = openDb();
  seeded = seedTenants(db);
  bindings.env.DB = asD1(db);
});

describe.each(ROUTES)("POST /api/$name/void", ({ post, mode, target }) => {
  const message =
    target === "entries" ? "Entry marked as void." : "Weighment and linked entries marked as void.";
  const affected = target === "entries" ? 1 : 2;

  it.each(["manager", "admin"] as const)("%s voids the record: 200", async (role) => {
    const ids = addRecords(mode, seeded.centers.oneA);
    sessionAs(role === "admin" ? "admin-1" : "manager-1", role, seeded.factories.one);

    const res = await call(post, { id: ids[target], reason: REASON });

    expect(res).toEqual({ status: 200, body: { success: true, message } });
    expect(recordType(mode, target, ids[target])).toBe("void");
    expect(changelogs(mode)).toBe(affected);
  });

  it("operator gets 403 and nothing changes", async () => {
    const ids = addRecords(mode, seeded.centers.oneA);
    sessionAs("operator-1", "operator", seeded.factories.one);

    const res = await call(post, { id: ids[target], reason: REASON });

    expect(res).toEqual({ status: 403, body: { error: "Forbidden" } });
    expect(recordType(mode, target, ids[target])).not.toBe("void");
    expect(changelogs(mode)).toBe(0);
  });

  it("another factory's id is 404 and nothing changes", async () => {
    const ids = addRecords(mode, seeded.centers.two);
    sessionAs("manager-1", "manager", seeded.factories.one);

    const res = await call(post, { id: ids[target], reason: REASON });

    const label = target === "entries" ? "Entry" : "Weighment";
    expect(res).toEqual({ status: 404, body: { error: `${label} not found.` } });
    expect(recordType(mode, target, ids[target])).not.toBe("void");
    expect(changelogs(mode)).toBe(0);
  });

  it.each([
    [{ id: 1, reason: "abc" }, "Reason must be at least 5 characters."],
    [{ id: 0, reason: REASON }, "Record ID must be a positive integer"],
    [{ id: 1, reason: REASON, extra: true }, undefined],
  ])("rejects body %j with 400", async (body, error) => {
    sessionAs("manager-1", "manager", seeded.factories.one);

    const res = await call(post, body);

    expect(res.status).toBe(400);
    if (error) expect(res.body).toEqual({ error });
    expect(changelogs(mode)).toBe(0);
  });

  it("no session is 401", async () => {
    auth.user = null;
    expect(await call(post, { id: 1, reason: REASON })).toEqual({
      status: 401,
      body: { error: "Unauthorized" },
    });
  });
});
