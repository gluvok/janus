import type { CloudContext } from "void";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { manualWeighmentSchema } from "@/schemas/weighments";

import { GET, POST } from "../../routes/api/weighments/manual";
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

const URL_MANUAL = "http://localhost/api/weighments/manual";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);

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

function form(inCenter: number, outCenter: number) {
  const body = new FormData();
  body.set("vehicle_number", "MH12AB1234");
  body.set("in_center_id", String(inCenter));
  body.set("out_center_id", String(outCenter));
  body.set("in_weight", "12000");
  body.set("out_weight", "8000");
  body.append("in_images", new File([JPEG], "in.jpg", { type: "image/jpeg" }));
  body.append("out_images", new File([JPEG], "out.jpg", { type: "image/jpeg" }));
  return new Request(URL_MANUAL, { method: "POST", body });
}

describe("POST /api/weighments/manual", () => {
  test("an operator may create: 201 with the data and message", async () => {
    const res = await call(POST, form(tenants.centers.oneA, tenants.centers.oneB));
    expect(res).toEqual({
      status: 201,
      body: {
        data: { weighment_id: 1, in_entry_id: 1, out_entry_id: 2 },
        message: "Manual weighment recorded successfully.",
      },
    });
    expect(state.storage.put).toHaveBeenCalledTimes(2);
  });

  test("a header-less 7.1 MB body is 413", async () => {
    const chunk = new Uint8Array(64 * 1024);
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent >= 7_100_000) return controller.close();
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

  test("another factory's center is 400 and nothing is uploaded", async () => {
    expect(await call(POST, form(tenants.centers.two, tenants.centers.oneA))).toEqual({
      status: 400,
      body: { error: "Center not found." },
    });
    expect(state.storage.put).not.toHaveBeenCalled();
  });

  test("no session is 401", async () => {
    state.user = null;
    expect(await call(POST, form(tenants.centers.oneA, tenants.centers.oneB))).toEqual({
      status: 401,
      body: { error: "Unauthorized" },
    });
  });
});

describe("GET /api/weighments/manual", () => {
  function seedWeighments() {
    sqlite.exec(`
      INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, type, images) VALUES
        (${tenants.centers.oneA}, 'operator-1', 'MH12AB1234', 12000, 'in', '["1/a.jpg"]'),
        (${tenants.centers.oneB}, 'manager-1', 'MH12AB1234', 8000, 'out', '["1/b.jpg"]'),
        (${tenants.centers.two}, 'admin-2', 'KA01CD5678', 5000, 'in', '[]'),
        (${tenants.centers.two}, 'admin-2', 'KA01CD5678', 9000, 'out', '[]');
      INSERT INTO manual_weighments (in_entry_id, out_entry_id, gross, tare, type) VALUES
        (1, 2, 12000, 8000, 'inbound'),
        (3, 4, 9000, 5000, 'outbound');
      INSERT INTO manual_changelogs (entry_id, weighment_id, action, entry_type, reason, actor_id)
        VALUES (2, 1, 'void', 'out', 'Wrong truck', 'manager-1');`);
  }

  const list = (query = "") => call(GET, new Request(`${URL_MANUAL}${query}`));

  test("the list stays factory-scoped", async () => {
    seedWeighments();
    const one = await list();
    expect(one.status).toBe(200);
    expect((one.body.data as { id: number }[]).map((row) => row.id)).toEqual([1]);
    expect(one.body.totalCount).toBe(1);

    state.user = sessionUser("admin-2", "admin", tenants.factories.two);
    const two = await list();
    expect((two.body.data as { id: number }[]).map((row) => row.id)).toEqual([2]);
    // A search for factory one's plate or creator finds nothing from factory two.
    expect((await list("?search=MH12AB1234")).body.data).toEqual([]);
    expect((await list("?search=operator-1")).body.data).toEqual([]);
  });

  test("rows match the manual weighment schema, with entries, photos, creators and changelogs", async () => {
    seedWeighments();
    const rows = (await list()).body.data as unknown[];
    const [row] = rows.map((r) => manualWeighmentSchema.parse(r));
    expect(row).toMatchObject({
      id: 1,
      factory_id: tenants.factories.one,
      vehicle_number: "MH12AB1234",
      gross: 12000,
      tare: 8000,
      net: 4000,
      in_weight: 12000,
      out_weight: 8000,
      type: "inbound",
      in_center_name: "Center One A",
      out_center_name: "Center One B",
      in_images: ["1/a.jpg"],
      out_images: ["1/b.jpg"],
      images: ["1/a.jpg", "1/b.jpg"],
      in_creator_id: "operator-1",
      in_creator_role: "operator",
      out_creator_username: "manager-1",
      out_creator_role: "manager",
    });
    expect(row?.changelogs).toMatchObject([{ entry_id: 2, action: "void", actor_id: "manager-1" }]);
  });

  test("search matches a center name, a creator and net weight within the factory", async () => {
    seedWeighments();
    const ids = async (query: string) =>
      ((await list(query)).body.data as { id: number }[]).map((row) => row.id);
    expect(await ids("?search=center one b")).toEqual([1]);
    expect(await ids("?search=manager-1")).toEqual([1]);
    expect(await ids("?search=4000")).toEqual([1]);
    expect(await ids("?search=center two")).toEqual([]);
  });
});
