import type { CloudContext } from "void";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { manualEntrySchema } from "@/schemas/entries";

import { GET, POST } from "../../routes/api/entries/manual";
import { asD1 } from "../device-ingest/sqlite-d1";
import { openListDb } from "../list/drizzle-d1";
import { seedTenants, type SeededTenants } from "../server/seed-db";

const state = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  d1: null as unknown,
  db: null as unknown,
  storage: { put: async (_key: string) => null, delete: async (_keys: string[]) => undefined },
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
vi.mock("void/storage", () => ({ storage: state.storage }));

const URL_MANUAL = "http://localhost/api/entries/manual";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

let tenants: SeededTenants;
let sqlite: ReturnType<typeof openListDb>["sqlite"];

const sessionUser = (id: string, role: string, factoryId: number) => ({
  id,
  name: `User ${id}`,
  username: id,
  role,
  factoryId,
  email: `${id}@janus.invalid`,
  emailVerified: false,
  createdAt: new Date(0),
  updatedAt: new Date(0),
});

beforeEach(() => {
  const opened = openListDb();
  sqlite = opened.sqlite;
  tenants = seedTenants(sqlite);
  state.d1 = asD1(sqlite);
  state.db = opened.db;
  state.user = sessionUser("operator-1", "operator", tenants.factories.one);
  state.storage.put = vi.fn(async (_key: string) => null);
  state.storage.delete = vi.fn(async (_keys: string[]) => undefined);
});

const ctx = (request: Request) => ({ req: { raw: request, url: request.url } }) as CloudContext;

async function call(
  handler: typeof GET | typeof POST,
  request: Request,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = (await handler(ctx(request))) as Response | Record<string, unknown>;
  if (!(res instanceof Response)) return { status: 200, body: res };
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

function form(center: number, file = new File([JPEG], "p.jpg", { type: "image/jpeg" })) {
  const body = new FormData();
  body.set("vehicle_number", "MH12AB1234");
  body.set("center_id", String(center));
  body.set("weight", "4200");
  body.append("images", file);
  return new Request(URL_MANUAL, { method: "POST", body });
}

describe("POST /api/entries/manual", () => {
  test("an operator may create: 201 with the data and message", async () => {
    const res = await call(POST, form(tenants.centers.oneA));
    expect(res).toEqual({
      status: 201,
      body: {
        data: { entry_id: 1, type: "in", weighment_id: null },
        message: "Manual entry recorded successfully.",
      },
    });
  });

  test("a header-less 4.1 MB body is 413", async () => {
    const chunk = new Uint8Array(64 * 1024);
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent >= 4_100_000) return controller.close();
        sent += chunk.byteLength;
        controller.enqueue(chunk);
      },
    });
    const request = new Request(URL_MANUAL, {
      method: "POST",
      body,
      headers: { "content-type": "multipart/form-data; boundary=x" },
      duplex: "half",
    } as RequestInit);
    expect(request.headers.get("content-length")).toBeNull();
    expect(await call(POST, request)).toEqual({
      status: 413,
      body: { error: "Request body too large." },
    });
    expect(state.storage.put).not.toHaveBeenCalled();
  });

  test("a PNG declared as JPEG is 400", async () => {
    const png = new File([PNG], "p.jpg", { type: "image/jpeg" });
    expect(await call(POST, form(tenants.centers.oneA, png))).toEqual({
      status: 400,
      body: { error: "Photo content does not match its file type." },
    });
    expect(state.storage.put).not.toHaveBeenCalled();
  });

  test("another factory's center is 400", async () => {
    expect(await call(POST, form(tenants.centers.two))).toEqual({
      status: 400,
      body: { error: "Center not found." },
    });
  });

  test("no session is 401", async () => {
    state.user = null;
    expect(await call(POST, form(tenants.centers.oneA))).toEqual({
      status: 401,
      body: { error: "Unauthorized" },
    });
  });
});

describe("GET /api/entries/manual", () => {
  function seedEntries() {
    sqlite.exec(`
      INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, type, images) VALUES
        (${tenants.centers.oneA}, 'operator-1', 'MH12AB1234', 12000, 'in', '["1/a.jpg"]'),
        (${tenants.centers.oneB}, 'manager-1', 'MH12AB1234', 8000, 'out', '[]'),
        (${tenants.centers.oneA}, 'manager-1', 'KA01CD5678', 3000, 'in', '[]'),
        (${tenants.centers.two}, 'admin-2', 'MH12AB1234', 5000, 'in', '[]');
      INSERT INTO manual_weighments (in_entry_id, out_entry_id, gross, tare, type)
        VALUES (1, 2, 12000, 8000, 'inbound');`);
  }

  const list = (query = "") => call(GET, new Request(`${URL_MANUAL}${query}`));

  test("the list source filters by the session factory", async () => {
    seedEntries();
    const one = await list();
    expect(one.status).toBe(200);
    const ids = (one.body.data as { id: number }[]).map((row) => row.id).sort();
    expect(ids).toEqual([1, 2, 3]);
    expect(one.body.total_count).toBe(3);

    state.user = sessionUser("admin-2", "admin", tenants.factories.two);
    const two = await list();
    expect((two.body.data as { id: number }[]).map((row) => row.id)).toEqual([4]);
  });

  test("rows match the manual entry schema, with creator, link and weighment", async () => {
    seedEntries();
    const rows = (await list()).body.data as unknown[];
    const parsed = rows.map((row) => manualEntrySchema.parse(row));
    const first = parsed.find((row) => row.id === 1);
    expect(first).toMatchObject({
      creator_id: "operator-1",
      creator_name: "User operator-1",
      creator_username: "operator-1",
      creator_role: "operator",
      is_linked: true,
      weighment_id: 1,
      linked_entry_id: 2,
      images: ["1/a.jpg"],
    });
    expect(first?.weighment).toMatchObject({
      in_entry_id: 1,
      out_entry_id: 2,
      net: 4000,
      in_creator_id: "operator-1",
      out_creator_id: "manager-1",
      out_creator_role: "manager",
    });
    expect(parsed.find((row) => row.id === 3)).toMatchObject({ is_linked: false, weighment: null });
  });

  test("search matches the creator's name or username within the factory", async () => {
    seedEntries();
    const byUsername = await list("?search=manager-1");
    expect((byUsername.body.data as { id: number }[]).map((row) => row.id).sort()).toEqual([2, 3]);
    // admin-2 created entry 4 in factory two; factory one never sees it.
    const otherFactory = await list("?search=admin-2");
    expect(otherFactory.body.data).toEqual([]);
  });
});
