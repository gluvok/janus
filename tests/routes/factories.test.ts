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

const { GET, PATCH } = await import("../../routes/api/factories");

const URL_ = "http://localhost/api/factories";
const OLD = "2020-01-01T00:00:00.000Z";
type Handler = (c: unknown) => Promise<unknown>;

async function call(handler: unknown, init?: RequestInit) {
  const request = new Request(URL_, init);
  const out = await (handler as Handler)({ req: { url: URL_, raw: request } });
  if (out instanceof Response) return { status: out.status, body: (await out.json()) as any };
  return { status: 200, body: out as any };
}

const patch = (body: unknown) =>
  call(PATCH, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

let handle: ReturnType<typeof openListDb>;
let tenants: SeededTenants;

function signIn(key: keyof SeededTenants["users"]) {
  const role = key.replace(/(One|Two)$/, "");
  const factoryId = key.endsWith("Two") ? tenants.factories.two : tenants.factories.one;
  mocks.user = { id: tenants.users[key], name: key, username: key, role, factoryId };
}

const factoryRow = (id: number) =>
  handle.sqlite
    .prepare("SELECT name, receipt_images_per_row, updated_at FROM factories WHERE id = ?")
    .get(id);

beforeEach(() => {
  handle = openListDb();
  tenants = seedTenants(handle.sqlite);
  handle.sqlite.exec(`UPDATE factories SET updated_at = '${OLD}'`);
  mocks.db = handle.db;
  mocks.limits = [];
  signIn("adminOne");
});

test.each(["adminOne", "managerOne", "operatorOne"] as const)(
  "GET by %s answers { data: factory } with the five projected columns",
  async (key) => {
    signIn(key);
    const { status, body } = await call(GET);

    expect(status).toBe(200);
    expect(Object.keys(body)).toEqual(["data"]);
    expect(Object.keys(body.data).sort()).toEqual([
      "created_at",
      "id",
      "name",
      "receipt_images_per_row",
      "updated_at",
    ]);
    expect(body.data).toMatchObject({
      id: tenants.factories.one,
      name: "Factory One",
      receipt_images_per_row: 2,
    });
    expect(mocks.limits).toEqual([["read_factory", tenants.users[key]]]);
  },
);

test("GET is scoped to the session factory and never returns the api_key_hash", async () => {
  const one = await call(GET);
  signIn("adminTwo");
  const two = await call(GET);

  expect(one.body.data.name).toBe("Factory One");
  expect(two.body.data).toMatchObject({ id: tenants.factories.two, name: "Factory Two" });
  for (const { body } of [one, two]) {
    expect(JSON.stringify(body)).not.toContain("api_key_hash");
    expect(JSON.stringify(body)).not.toMatch(/[0-9a-f]{64}/);
  }
});

test("a session whose factory is gone gets 404 on GET and PATCH", async () => {
  mocks.user = { ...(mocks.user as object), factoryId: 999 };
  const read = await call(GET);
  const write = await patch({ name: "Renamed Factory" });
  expect(read).toEqual({ status: 404, body: { error: "Factory not found." } });
  expect(write).toEqual({ status: 404, body: { error: "Factory not found." } });
  expect(factoryRow(tenants.factories.one)).toMatchObject({ name: "Factory One" });
});

test("GET without a session is 401", async () => {
  mocks.user = null;
  const { status, body } = await call(GET);
  expect(status).toBe(401);
  expect(body).toEqual({ error: "Unauthorized" });
});

test.each(["managerOne", "operatorOne"] as const)(
  "PATCH by %s is 403 and changes nothing",
  async (key) => {
    signIn(key);
    const { status, body } = await patch({ name: "Renamed Factory" });

    expect(status).toBe(403);
    expect(body).toEqual({ error: "Forbidden" });
    expect(factoryRow(tenants.factories.one)).toEqual({
      name: "Factory One",
      receipt_images_per_row: 2,
      updated_at: OLD,
    });
    expect(mocks.limits[0]?.[0]).toBe("factory_update");
  },
);

test("PATCH by an admin updates name and receipt_images_per_row and answers { data }", async () => {
  const { status, body } = await patch({ name: "  Renamed Factory  ", receipt_images_per_row: 1 });

  expect(status).toBe(200);
  expect(Object.keys(body)).toEqual(["data"]);
  expect(body.data).toMatchObject({
    id: tenants.factories.one,
    name: "Renamed Factory",
    receipt_images_per_row: 1,
  });
  expect(Object.keys(body.data).sort()).toEqual([
    "created_at",
    "id",
    "name",
    "receipt_images_per_row",
    "updated_at",
  ]);
  expect(body.data.updated_at).not.toBe(OLD);
  expect(JSON.stringify(body)).not.toContain("api_key_hash");
  expect(factoryRow(tenants.factories.one)).toEqual({
    name: "Renamed Factory",
    receipt_images_per_row: 1,
    updated_at: body.data.updated_at,
  });
});

test("PATCH with one field leaves the other as it was", async () => {
  const name = await patch({ name: "Renamed Factory" });
  expect(name.body.data).toMatchObject({ name: "Renamed Factory", receipt_images_per_row: 2 });

  const rows = await patch({ receipt_images_per_row: 1 });
  expect(rows.body.data).toMatchObject({ name: "Renamed Factory", receipt_images_per_row: 1 });
});

test("PATCH only ever writes the session factory", async () => {
  await patch({ name: "Renamed Factory", receipt_images_per_row: 1 });
  expect(factoryRow(tenants.factories.two)).toEqual({
    name: "Factory Two",
    receipt_images_per_row: 2,
    updated_at: OLD,
  });
});

test("PATCH with receipt_images_per_row = 3 is 400 and changes nothing", async () => {
  const { status, body } = await patch({ receipt_images_per_row: 3 });

  expect(status).toBe(400);
  expect(body).toEqual({ error: "Cannot exceed 2" });
  expect(factoryRow(tenants.factories.one)).toMatchObject({ receipt_images_per_row: 2 });
});

test.each([
  ["receipt_images_per_row = 0", { receipt_images_per_row: 0 }],
  ["a fractional receipt_images_per_row", { receipt_images_per_row: 1.5 }],
  ["a short name", { name: "ab" }],
  ["a long name", { name: "x".repeat(51) }],
  ["an empty body", {}],
  ["an unknown field", { name: "Renamed Factory", api_key_hash: "0".repeat(64) }],
  ["an id", { id: 2, name: "Renamed Factory" }],
])("PATCH with %s is 400 and changes nothing", async (_label, input) => {
  const { status, body } = await patch(input);
  expect(status).toBe(400);
  expect(typeof body.error).toBe("string");
  expect(factoryRow(tenants.factories.one)).toEqual({
    name: "Factory One",
    receipt_images_per_row: 2,
    updated_at: OLD,
  });
  expect(factoryRow(tenants.factories.two)).toMatchObject({ name: "Factory Two" });
});

test("PATCH hides an unexpected database failure behind a plain 500", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.db = {
    update: () => {
      throw new Error("D1_ERROR: secret internal detail");
    },
  };
  const { status, body } = await patch({ name: "Renamed Factory" });
  expect(status).toBe(500);
  expect(body).toEqual({ error: "Internal Server Error" });
  log.mockRestore();
});
