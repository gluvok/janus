import type { DatabaseSync } from "node:sqlite";
import { beforeEach, expect, test, vi } from "vitest";

import { createDb } from "void/db";

import { openDb } from "../device-ingest/sqlite-d1";
import { asD1WithRaw } from "../list/drizzle-d1";
import { STAFF, type StaffKey, seedStaff, seedTenants } from "../server/seed-db";

const state = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  db: null as unknown,
  raw: null as D1Database | null,
}));

vi.mock("void", () => ({ defineHandler: <T>(handler: T) => handler }));
vi.mock("void/auth", () => ({
  requireAuth: () => {
    if (!state.user) throw Object.assign(new Error("Unauthorized"), { status: 401 });
    return state.user;
  },
}));
vi.mock("void/db", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  get db() {
    return state.db;
  },
}));
vi.mock("cloudflare:workers", () => ({
  env: {
    get DB() {
      return state.raw;
    },
  },
}));
vi.mock("../../durable-objects/rate-limit", () => ({
  RateLimit: { get: () => ({ hit: async () => ({ ok: true, retryAfterMs: 0 }) }) },
}));

const route = await import("../../routes/api/users/index");

type Handler = (c: unknown) => Promise<unknown>;
// oxlint-disable-next-line typescript/no-explicit-any -- response shapes vary per assertion
type Body = Record<string, any>;
let sqlite: DatabaseSync;
let factories: { one: number; two: number };

function signIn(key: StaffKey) {
  const { id, role, factory } = STAFF[key];
  state.user = { id, name: key, username: `staff.${key}`, role, factoryId: factories[factory] };
}

async function send(method: "GET" | "POST" | "PATCH" | "DELETE", body?: unknown, query = "") {
  const url = `http://localhost/api/users${query}`;
  const raw = new Request(url, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const out = await (route[method] as unknown as Handler)({ req: { raw, url } });
  if (out instanceof Response) return { status: out.status, body: (await out.json()) as Body };
  return { status: 200, body: out as Body };
}

beforeEach(() => {
  sqlite = openDb();
  state.raw = asD1WithRaw(sqlite);
  state.db = createDb(state.raw);
  const tenants = seedTenants(sqlite);
  seedStaff(sqlite, tenants);
  factories = tenants.factories;
  signIn("admin");
});

test("GET lists only the session factory's users as a page, any signed-in role", async () => {
  signIn("operator");
  const res = await send("GET", undefined, "?role=operator&page_size=2");

  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ total_count: 3, page: 1, page_size: 2, total_pages: 2 });
  const rows = res.body.data as { factory_id: number; role: string }[];
  expect(rows).toHaveLength(2);
  expect(rows.every((row) => row.factory_id === factories.one && row.role === "operator")).toBe(
    true,
  );
});

test("GET without a session is 401 in the envelope", async () => {
  state.user = null;
  expect(await send("GET")).toEqual({ status: 401, body: { error: "Unauthorized" } });
});

test("POST creates in the session factory and GET then lists the user", async () => {
  const created = await send("POST", {
    name: "Route User",
    role: "manager",
    username: "route.user",
    password: "secret-1",
  });
  expect(created.status).toBe(201);
  expect(created.body.message).toBe("Staff user created successfully.");

  const listed = await send("GET", undefined, "?search=route.user&all=true");
  expect(listed.body.data).toEqual([
    expect.objectContaining({
      username: "route.user",
      factory_id: factories.one,
      is_linked: false,
    }),
  ]);
});

test("PATCH, DELETE are admin-only and wired to the handlers", async () => {
  signIn("manager");
  expect(await send("DELETE", { ids: [STAFF.operator.id] })).toEqual({
    status: 403,
    body: { error: "Forbidden" },
  });

  signIn("admin");
  const patched = await send("PATCH", {
    id: STAFF.operator.id,
    name: "Staff operator",
    role: "manager",
    username: "staff.operator",
    password: "",
  });
  expect(patched).toMatchObject({
    status: 200,
    body: { message: "Account updated successfully." },
  });

  expect(await send("DELETE", { ids: [STAFF.operator.id] })).toEqual({
    status: 200,
    body: { success: true, message: "Successfully deleted 1 account." },
  });
  expect(
    sqlite.prepare(`SELECT id FROM "user" WHERE id = ?`).get(STAFF.operator.id),
  ).toBeUndefined();
});
