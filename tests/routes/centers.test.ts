import { beforeEach, expect, test, vi } from "vitest";

import { openListDb } from "../list/drizzle-d1";
import { seedTenants, type SeededTenants } from "../server/seed-db";

const mocks = vi.hoisted(() => ({
  db: null as unknown,
  user: null as Record<string, unknown> | null,
  limits: [] as [string, string][],
}));

vi.mock("void", () => ({ defineHandler: <T>(handler: T) => handler }));
vi.mock("void/auth", () => ({
  requireAuth: () => {
    if (!mocks.user) throw Object.assign(new Error("Unauthorized"), { status: 401 });
    return mocks.user;
  },
}));
vi.mock("@/server/rate-limit/enforce", () => ({
  enforceRateLimit: async (name: string, key: string) => {
    mocks.limits.push([name, key]);
    return null;
  },
}));
// The route's `db` is the node:sqlite-backed Drizzle client of the current test.
vi.mock("void/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("void/db")>()),
  db: new Proxy(
    {},
    {
      get: (_target, prop) => {
        const value = Reflect.get(mocks.db as object, prop);
        return typeof value === "function" ? value.bind(mocks.db) : value;
      },
    },
  ),
}));

const { GET, PATCH } = await import("../../routes/api/centers");

const ORIGIN = "http://localhost/api/centers";
type Handler = (c: unknown) => Promise<unknown>;

async function call(handler: unknown, url: string, init?: RequestInit) {
  const request = new Request(url, init);
  const out = await (handler as Handler)({ req: { url, raw: request } });
  if (out instanceof Response) return { status: out.status, body: (await out.json()) as any };
  return { status: 200, body: out as any };
}

const patch = (body: unknown, contentType = "application/json") =>
  call(PATCH, ORIGIN, {
    method: "PATCH",
    headers: { "content-type": contentType },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

let handle: ReturnType<typeof openListDb>;
let tenants: SeededTenants;

function signIn(key: keyof SeededTenants["users"]) {
  const role = key.replace(/(One|Two)$/, "");
  const factoryId = key.endsWith("Two") ? tenants.factories.two : tenants.factories.one;
  mocks.user = {
    id: tenants.users[key],
    name: `User ${key}`,
    username: tenants.users[key],
    role,
    factoryId,
  };
}

const centerRow = (id: number) =>
  handle.sqlite.prepare("SELECT name, updated_at FROM centers WHERE id = ?").get(id);

beforeEach(() => {
  handle = openListDb();
  tenants = seedTenants(handle.sqlite);
  handle.sqlite.exec("UPDATE centers SET updated_at = '2020-01-01T00:00:00.000Z'");
  mocks.db = handle.db;
  mocks.limits = [];
  signIn("adminOne");
});

test("GET lists only the session factory's centers with exactly four columns", async () => {
  const { status, body } = await call(GET, ORIGIN);

  expect(status).toBe(200);
  expect(body).toMatchObject({ total_count: 2, page: 1, page_size: 15, total_pages: 1 });
  expect(body.data.map((row: { name: string }) => row.name)).toEqual([
    "Center One B",
    "Center One A",
  ]);
  for (const row of body.data) {
    expect(Object.keys(row).sort()).toEqual(["created_at", "id", "name", "updated_at"]);
  }
  expect(mocks.limits).toEqual([["read_centers", "admin-1"]]);
});

test("GET never returns an api_key_hash, a factory id or another factory's center", async () => {
  for (const query of ["", "?all=true", "?search=center", "?sort=name.asc&page_size=1"]) {
    const { body } = await call(GET, `${ORIGIN}${query}`);
    const text = JSON.stringify(body);
    expect(text).not.toContain("api_key_hash");
    expect(text).not.toMatch(/[0-9a-f]{64}/);
    expect(text).not.toContain("Center Two A");
    expect(text).not.toContain("factory_id");
  }
});

test("GET is scoped for factory two too, and a search cannot reach across factories", async () => {
  signIn("adminTwo");
  const own = await call(GET, ORIGIN);
  expect(own.body.data.map((row: { name: string }) => row.name)).toEqual(["Center Two A"]);

  const cross = await call(GET, `${ORIGIN}?search=Center One`);
  expect(cross.body).toMatchObject({ data: [], total_count: 0 });
});

test("GET all=true answers just { data }; search and sort apply", async () => {
  const all = await call(GET, `${ORIGIN}?all=true&sort=name.asc`);
  expect(Object.keys(all.body)).toEqual(["data"]);
  expect(all.body.data.map((row: { name: string }) => row.name)).toEqual([
    "Center One A",
    "Center One B",
  ]);

  const found = await call(GET, `${ORIGIN}?search=one%20b`);
  expect(found.body.data.map((row: { id: number }) => row.id)).toEqual([tenants.centers.oneB]);
  const byId = await call(GET, `${ORIGIN}?search=${tenants.centers.oneA}`);
  expect(byId.body.data.map((row: { id: number }) => row.id)).toEqual([tenants.centers.oneA]);
});

test("GET without a session is 401 and spends no rate-limit point", async () => {
  mocks.user = null;
  const { status, body } = await call(GET, ORIGIN);
  expect(status).toBe(401);
  expect(body).toEqual({ error: "Unauthorized" });
  expect(mocks.limits).toEqual([]);
});

test.each(["managerOne", "operatorOne"] as const)(
  "PATCH by %s is 403 and changes nothing",
  async (key) => {
    signIn(key);
    const { status, body } = await patch({ id: tenants.centers.oneA, name: "Renamed Center" });

    expect(status).toBe(403);
    expect(body).toEqual({ error: "Forbidden" });
    expect(centerRow(tenants.centers.oneA)).toEqual({
      name: "Center One A",
      updated_at: "2020-01-01T00:00:00.000Z",
    });
    expect(mocks.limits[0]?.[0]).toBe("center_update");
  },
);

test("PATCH of another factory's center is 404 and changes nothing", async () => {
  const { status, body } = await patch({ id: tenants.centers.two, name: "Hijacked Center" });

  expect(status).toBe(404);
  expect(body).toEqual({ error: "Center not found or has been deleted." });
  expect(centerRow(tenants.centers.two)).toEqual({
    name: "Center Two A",
    updated_at: "2020-01-01T00:00:00.000Z",
  });
});

test("PATCH of an id that does not exist is 404", async () => {
  const { status, body } = await patch({ id: 9999, name: "Nobody Home" });
  expect(status).toBe(404);
  expect(body).toEqual({ error: "Center not found or has been deleted." });
});

test("PATCH by an admin renames the center, bumps updated_at and answers the four columns", async () => {
  const { status, body } = await patch({ id: tenants.centers.oneA, name: "  Renamed Center  " });

  expect(status).toBe(200);
  expect(body.message).toBe('Center "Renamed Center" updated successfully.');
  expect(Object.keys(body.data).sort()).toEqual(["created_at", "id", "name", "updated_at"]);
  expect(body.data).toMatchObject({ id: tenants.centers.oneA, name: "Renamed Center" });
  expect(body.data.updated_at).not.toBe("2020-01-01T00:00:00.000Z");
  expect(body.data.updated_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  expect(JSON.stringify(body)).not.toContain("api_key_hash");
  expect(centerRow(tenants.centers.oneA)).toEqual({
    name: "Renamed Center",
    updated_at: body.data.updated_at,
  });
  // The neighbours are untouched.
  expect(centerRow(tenants.centers.oneB)).toMatchObject({ name: "Center One B" });
  expect(centerRow(tenants.centers.two)).toMatchObject({ name: "Center Two A" });
});

test("PATCH to a name taken in the same factory is 409; the same name in another factory is fine", async () => {
  const clash = await patch({ id: tenants.centers.oneA, name: "Center One B" });
  expect(clash.status).toBe(409);
  expect(clash.body).toEqual({
    error: 'Center with name "Center One B" already exists in this factory.',
  });
  expect(centerRow(tenants.centers.oneA)).toMatchObject({ name: "Center One A" });

  const elsewhere = await patch({ id: tenants.centers.oneA, name: "Center Two A" });
  expect(elsewhere.status).toBe(200);
  expect(elsewhere.body.data.name).toBe("Center Two A");
});

test.each([
  ["a short name", { id: 1, name: "ab" }],
  ["a long name", { id: 1, name: "x".repeat(51) }],
  ["a non-integer id", { id: 1.5, name: "Renamed Center" }],
  ["a missing id", { name: "Renamed Center" }],
  ["an extra field", { id: 1, name: "Renamed Center", api_key_hash: "0".repeat(64) }],
])("PATCH with %s is 400 and changes nothing", async (_label, input) => {
  const { status, body } = await patch(input);
  expect(status).toBe(400);
  expect(typeof body.error).toBe("string");
  expect(centerRow(tenants.centers.oneA)).toMatchObject({ name: "Center One A" });
});

test("PATCH accepts only an application/json body", async () => {
  const { status } = await patch(`{"id":1,"name":"Renamed Center"}`, "text/plain");
  expect(status).toBe(400);
  expect(centerRow(tenants.centers.oneA)).toMatchObject({ name: "Center One A" });
});

test("PATCH hides an unexpected database failure behind a plain 500", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const failing = Promise.reject(new Error("D1_ERROR: secret internal detail"));
  failing.catch(() => {});
  mocks.db = { update: () => ({ set: () => ({ where: () => ({ returning: () => failing }) }) }) };
  const { status, body } = await patch({ id: tenants.centers.oneA, name: "Renamed Center" });
  expect(status).toBe(500);
  expect(body).toEqual({ error: "Internal Server Error" });
  expect(JSON.stringify(body)).not.toContain("secret");
  log.mockRestore();
});
