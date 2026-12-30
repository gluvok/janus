// Factory Read API v1 (/api/v1/{entries,weighments}/{automatic,manual}) and factory-key
// photo access (/api/photos/<factoryId>/<file>): serialization, key auth, brute-force & factory
// rate limits, strict query validation, sorting/filtering/paging, and tenant isolation.
import type { CloudContext } from "void";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { sha256Hex } from "@/device-ingest/center-auth";
import type { AutomaticEntry, ManualEntry } from "@/schemas/entries";
import type { AutomaticWeighment, ManualWeighment } from "@/schemas/weighments";

import { asD1 } from "../device-ingest/sqlite-d1";
import { openListDb } from "../list/drizzle-d1";
import { seedTenants, type SeededTenants } from "../server/seed-db";

const state = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  d1: null as unknown,
  db: null as unknown,
  objects: new Map<string, { body: string; etag: string }>(),
  limiters: {
    failResult: { ok: true, retryAfterMs: 0 },
    apiResult: { ok: true, retryAfterMs: 0 },
    peekSpy: null as null | ((key: string) => Promise<{ ok: boolean; retryAfterMs: number }>),
    failSpy: null as null | ((key: string) => Promise<void>),
    hitSpy: null as null | ((key: string) => Promise<{ ok: boolean; retryAfterMs: number }>),
  },
}));

vi.mock("void/auth", () => ({
  requireAuth: () => {
    if (!state.user) throw Object.assign(new Error("Unauthorized"), { status: 401 });
    return state.user;
  },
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
vi.mock("void/storage", () => ({
  storage: {
    get: async (key: string) => {
      const hit = state.objects.get(key);
      if (!hit) return null;
      return {
        body: hit.body,
        httpEtag: hit.etag,
        writeHttpMetadata: (h: Headers) => h.set("content-type", "image/jpeg"),
      };
    },
  },
}));
vi.mock("../../durable-objects/rate-limit", () => ({
  RateLimit: {
    get: (key: string) => ({
      peek: () =>
        state.limiters.peekSpy
          ? state.limiters.peekSpy(key)
          : Promise.resolve(state.limiters.failResult),
      fail: async () => {
        if (state.limiters.failSpy) await state.limiters.failSpy(key);
      },
      hit: () =>
        state.limiters.hitSpy
          ? state.limiters.hitSpy(key)
          : Promise.resolve(state.limiters.apiResult),
      clear: async () => {},
    }),
  },
}));

const { toPublicEntry, toPublicWeighment } = await import("@/server/factory-api/serialize");
const routes = {
  "/api/v1/weighments/automatic": await import("../../routes/api/v1/weighments/automatic"),
  "/api/v1/weighments/manual": await import("../../routes/api/v1/weighments/manual"),
  "/api/v1/entries/automatic": await import("../../routes/api/v1/entries/automatic"),
  "/api/v1/entries/manual": await import("../../routes/api/v1/entries/manual"),
};
const photosRoute = await import("../../routes/api/photos/[...key]");

const KEY_ONE = "f".repeat(64);
const KEY_TWO = "e".repeat(64);

let sqlite: ReturnType<typeof openListDb>["sqlite"];
let tenants: SeededTenants;
let keySeq = 0;

function makeContext(request: Request, params: Record<string, string> = {}): CloudContext {
  return {
    req: {
      raw: request,
      url: request.url,
      header: (name: string) => request.headers.get(name) ?? undefined,
      param: (name: string) => params[name],
    },
    notFound: () => new Response(null, { status: 404 }),
  } as unknown as CloudContext;
}

const routeFor = (path: string) => routes[path.split("?")[0] as keyof typeof routes];
const callGet = (
  path: string,
  key: string | null = KEY_ONE,
  ip = "10.7.0.1",
): Promise<Response> => {
  const request = new Request(`http://api.test${path}`, {
    headers: { "CF-Connecting-IP": ip, ...(key !== null ? { "x-api-key": key } : {}) },
  });
  return routeFor(path).GET(makeContext(request)) as Promise<Response>;
};
interface ListPage<TRow = { id: number; in: { images: string[]; entered_by: unknown } }> {
  data: TRow[];
  total_count: number;
  page: number;
  page_size: number;
  total_pages: number;
}
const getJson = async <TRow = { id: number; in: { images: string[]; entered_by: unknown } }>(
  path: string,
  key: string | null = KEY_ONE,
): Promise<ListPage<TRow>> => (await callGet(path, key)).json() as Promise<ListPage<TRow>>;
const callPhotosGet = (request: Request, key: string): Promise<Response> =>
  photosRoute.GET(makeContext(request, { key })) as Promise<Response>;

function insertAutoEntry(
  centerId: number,
  plate: string,
  weight: number,
  type: "in" | "out" | "void",
  createdAt: string,
  images: string[] = [],
) {
  const key = `019b1c2a-0000-7000-8000-${String(++keySeq).padStart(12, "0")}`;
  return Number(
    sqlite
      .prepare(
        `INSERT INTO automatic_entries (center_id, vehicle_number, weight, type, images, idempotency_key, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(centerId, plate, weight, type, JSON.stringify(images), key, createdAt, createdAt)
      .lastInsertRowid,
  );
}

function insertManualEntry(
  centerId: number,
  creatorId: string,
  plate: string,
  weight: number,
  type: "in" | "out" | "void",
  createdAt: string,
  images: string[] = [],
) {
  return Number(
    sqlite
      .prepare(
        `INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, type, images, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(centerId, creatorId, plate, weight, type, JSON.stringify(images), createdAt, createdAt)
      .lastInsertRowid,
  );
}

function insertAutoWeighment(
  inEntryId: number,
  outEntryId: number,
  gross: number,
  tare: number,
  type: "inbound" | "outbound" | "void" | "split",
  createdAt: string,
) {
  return Number(
    sqlite
      .prepare(
        `INSERT INTO automatic_weighments (in_entry_id, out_entry_id, gross, tare, type, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(inEntryId, outEntryId, gross, tare, type, createdAt, createdAt).lastInsertRowid,
  );
}

function insertManualWeighment(
  inEntryId: number,
  outEntryId: number,
  gross: number,
  tare: number,
  type: "inbound" | "outbound" | "void",
  createdAt: string,
) {
  return Number(
    sqlite
      .prepare(
        `INSERT INTO manual_weighments (in_entry_id, out_entry_id, gross, tare, type, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(inEntryId, outEntryId, gross, tare, type, createdAt, createdAt).lastInsertRowid,
  );
}

beforeEach(async () => {
  const opened = openListDb();
  sqlite = opened.sqlite;
  tenants = seedTenants(sqlite);
  sqlite
    .prepare("UPDATE factories SET api_key_hash = ? WHERE id = ?")
    .run(await sha256Hex(KEY_ONE), tenants.factories.one);
  sqlite
    .prepare("UPDATE factories SET api_key_hash = ? WHERE id = ?")
    .run(await sha256Hex(KEY_TWO), tenants.factories.two);
  state.d1 = asD1(sqlite);
  state.db = opened.db;
  state.user = null;
  state.objects.clear();
  state.limiters = {
    failResult: { ok: true, retryAfterMs: 0 },
    apiResult: { ok: true, retryAfterMs: 0 },
    peekSpy: null,
    failSpy: null,
    hitSpy: null,
  };
  keySeq = 0;
});

describe("serialization", () => {
  const change = {
    id: 1,
    entry_id: 901,
    weighment_id: 412,
    new_weighment_id: 412,
    action: "plate_correction" as const,
    entry_type: "in" as const,
    old_vehicle_number: "OD02AB1284",
    new_vehicle_number: "OD02AB1234",
    reason: "Camera misread the plate",
    actor_id: "user-5",
    actor_name: "Asha",
    actor_username: "asha",
    actor_role: "manager" as const,
    created_at: "2026-12-14T06:01:00.000Z",
  };

  const automaticWeighment: AutomaticWeighment = {
    id: 412,
    factory_id: 7,
    in_entry_id: 901,
    out_entry_id: 917,
    vehicle_number: "OD02AB1234",
    gross: 18450,
    tare: 7210,
    net: 11240,
    in_weight: 18450,
    out_weight: 7210,
    type: "inbound",
    in_time: "2026-12-14T04:12:09.000Z",
    out_time: "2026-12-14T05:40:51.000Z",
    in_center_id: 3,
    in_center_name: "North Gate",
    out_center_id: 4,
    out_center_name: "South Gate",
    in_images: ["7/in.jpg"],
    out_images: ["https://cdn.example/out.jpg"],
    images: ["7/in.jpg", "https://cdn.example/out.jpg"],
    changes: [change],
    created_at: "2026-12-14T05:40:51.000Z",
    updated_at: "2026-12-14T06:01:00.000Z",
    plate_edited: true,
  };

  const manualWeighment: ManualWeighment = {
    id: 412,
    factory_id: 7,
    in_entry_id: 901,
    out_entry_id: 917,
    vehicle_number: "OD02AB1234",
    gross: 18450,
    tare: 7210,
    net: 11240,
    in_weight: 18450,
    out_weight: 7210,
    type: "inbound",
    in_time: "2026-12-14T04:12:09.000Z",
    out_time: "2026-12-14T05:40:51.000Z",
    in_center_id: 3,
    in_center_name: "North Gate",
    out_center_id: 4,
    out_center_name: "South Gate",
    in_images: ["7/in.jpg"],
    out_images: ["7/out.jpg"],
    images: ["7/in.jpg", "7/out.jpg"],
    changes: [change],
    created_at: "2026-12-14T05:40:51.000Z",
    updated_at: "2026-12-14T06:01:00.000Z",
    in_creator_id: "u-9",
    in_creator_name: "Ravi Kumar",
    in_creator_username: "ravi",
    in_creator_role: "operator",
    out_creator_id: "u-10",
    out_creator_name: "Mina",
    out_creator_username: "mina",
    out_creator_role: "manager",
  };

  const automaticEntry: AutomaticEntry = {
    id: 917,
    factory_id: 7,
    center_id: 4,
    center_name: "South Gate",
    vehicle_number: "OD02AB1234",
    weight: 7210,
    type: "out",
    weighment_id: 412,
    weighment_type: "inbound",
    linked_entry_id: 901,
    linked_entry_vehicle_number: "OD02AB1234",
    linked_entry_weight: 18450,
    linked_entry_center_id: 3,
    linked_entry_center_name: "North Gate",
    is_linked: true,
    images: ["7/out.jpg"],
    changes: [],
    created_at: "2026-12-14T05:40:51.000Z",
    updated_at: "2026-12-14T05:40:51.000Z",
    plate_edited: false,
    weighment: automaticWeighment,
  };

  const unpairedManualEntry: ManualEntry = {
    id: 917,
    factory_id: 7,
    center_id: 4,
    center_name: "South Gate",
    vehicle_number: "OD02AB1234",
    weight: 7210,
    type: "in",
    weighment_id: null,
    weighment_type: null,
    linked_entry_id: null,
    linked_entry_vehicle_number: null,
    linked_entry_weight: null,
    linked_entry_center_id: null,
    linked_entry_center_name: null,
    is_linked: false,
    images: ["7/out.jpg"],
    changes: [],
    created_at: "2026-12-14T05:40:51.000Z",
    updated_at: "2026-12-14T05:40:51.000Z",
    creator_id: "u-9",
    creator_name: "Ravi Kumar",
    creator_username: "ravi",
    creator_role: "operator",
    weighment: null,
  };

  const HIDDEN_KEYS =
    /"(factory_id|creator_id|creator_username|actor_id|actor_username|in_creator_username|in_creator_id|plate_edited|is_linked|linked_entry_id)"/;

  test("weighment is nested by side, turns photo keys into absolute URLs, and drops internal fields", () => {
    const record = toPublicWeighment(automaticWeighment, "automatic", "https://janus.example");
    expect(record).toEqual({
      id: 412,
      mode: "automatic",
      type: "inbound",
      vehicle_number: "OD02AB1234",
      gross: 18450,
      tare: 7210,
      net: 11240,
      in: {
        id: 901,
        time: "2026-12-14T04:12:09.000Z",
        weight: 18450,
        center: { id: 3, name: "North Gate" },
        images: ["https://janus.example/api/photos/7/in.jpg"],
        entered_by: null,
      },
      out: {
        id: 917,
        time: "2026-12-14T05:40:51.000Z",
        weight: 7210,
        center: { id: 4, name: "South Gate" },
        images: ["https://cdn.example/out.jpg"],
        entered_by: null,
      },
      changes: [
        {
          action: "plate_correction",
          entry_id: 901,
          weighment_id: 412,
          new_weighment_id: 412,
          entry_type: "in",
          old_vehicle_number: "OD02AB1284",
          new_vehicle_number: "OD02AB1234",
          reason: "Camera misread the plate",
          actor: { name: "Asha", role: "manager" },
          created_at: "2026-12-14T06:01:00.000Z",
        },
      ],
      created_at: "2026-12-14T05:40:51.000Z",
      updated_at: "2026-12-14T06:01:00.000Z",
    });
    expect(JSON.stringify(record)).not.toMatch(HIDDEN_KEYS);
  });

  test("a split weighment keeps its type and change provenance", () => {
    const record = toPublicWeighment(
      {
        ...automaticWeighment,
        type: "split",
        vehicle_number: "OD02AB1284",
        changes: [
          { ...change, weighment_id: 412, new_weighment_id: 430 },
          {
            ...change,
            id: 2,
            entry_id: 917,
            action: "split",
            entry_type: "out",
            weighment_id: 412,
            new_weighment_id: null,
            old_vehicle_number: null,
            new_vehicle_number: null,
          },
        ],
      },
      "automatic",
      "https://janus.example",
    );
    expect(record.type).toBe("split");
    expect(record.changes.map((c) => [c.action, c.weighment_id, c.new_weighment_id])).toEqual([
      ["plate_correction", 412, 430],
      ["split", 412, null],
    ]);
    expect(JSON.stringify(record)).not.toMatch(HIDDEN_KEYS);
  });

  test("manual weighments and entries expose entered_by without user ids or usernames", () => {
    const w = toPublicWeighment(manualWeighment, "manual", "https://janus.example");
    expect(w.in.entered_by).toEqual({ name: "Ravi Kumar", role: "operator" });
    expect(w.out.entered_by).toEqual({ name: "Mina", role: "manager" });
    expect(JSON.stringify(w)).not.toMatch(HIDDEN_KEYS);

    const autoE = toPublicEntry(automaticEntry, "automatic", "https://janus.example");
    expect(autoE.weighment).toMatchObject({
      id: 412,
      mode: "automatic",
      created_at: "2026-12-14T05:40:51.000Z",
    });
    expect(autoE.images).toEqual(["https://janus.example/api/photos/7/out.jpg"]);
    expect(JSON.stringify(autoE)).not.toMatch(HIDDEN_KEYS);

    const manE = toPublicEntry(unpairedManualEntry, "manual", "https://janus.example");
    expect(manE.weighment).toBeNull();
    expect(manE.entered_by).toEqual({ name: "Ravi Kumar", role: "operator" });
    expect(JSON.stringify(manE)).not.toMatch(HIDDEN_KEYS);
  });
});

describe("auth and rate limiting", () => {
  test("a missing or wrong key is a 401 with code, WWW-Authenticate, and private no-store cache", async () => {
    const failed: string[] = [];
    state.limiters.failSpy = async (k) => {
      failed.push(k);
    };
    const missing = await callGet("/api/v1/weighments/automatic", null);
    expect(missing.status).toBe(401);
    expect(missing.headers.get("www-authenticate")).toBe('ApiKey header="x-api-key"');
    expect(missing.headers.get("cache-control")).toBe("private, no-store");
    expect(await missing.json()).toEqual({
      error: "Send the factory's API key in the x-api-key header.",
      code: "unauthorized",
    });

    const wrong = await callGet("/api/v1/weighments/automatic", "a".repeat(64));
    expect(wrong.status).toBe(401);
    expect(wrong.headers.get("www-authenticate")).toBe('ApiKey header="x-api-key"');
    expect(await wrong.json()).toEqual({
      error: "The API key is not valid.",
      code: "unauthorized",
    });
    expect(failed).toEqual(["factory_key_fail:10.7.0.1", "factory_key_fail:10.7.0.1"]);
  });

  test("database lookup failures answer 500 internal_error without burning factory_key_fail budget", async () => {
    const failed: string[] = [];
    state.limiters.failSpy = async (k) => {
      failed.push(k);
    };
    const origD1 = state.d1;
    state.d1 = {
      prepare: () => ({
        bind: () => ({
          first: async () => {
            throw new Error("D1 down");
          },
        }),
      }),
    };
    try {
      const res = await callGet("/api/v1/weighments/automatic", KEY_ONE);
      expect(res.status).toBe(500);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
      expect(await res.json()).toEqual({ error: "Internal Server Error", code: "internal_error" });
      expect(failed).toEqual([]);
    } finally {
      state.d1 = origD1;
    }
  });

  test("an address blocked by factory_key_fail gets 429 before any auth lookup", async () => {
    state.limiters.failResult = { ok: false, retryAfterMs: 45_000 };
    const hitSpy = vi.fn(async () => ({ ok: true, retryAfterMs: 0 }));
    state.limiters.hitSpy = hitSpy;

    const blocked = await callGet("/api/v1/entries/manual", KEY_ONE, "10.8.0.1");
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("45");
    expect(blocked.headers.get("cache-control")).toBe("private, no-store");
    expect(await blocked.json()).toMatchObject({ code: "rate_limited" });
    expect(hitSpy).not.toHaveBeenCalled();
  });

  test("factory_api limit triggers 429 with rate_limited code", async () => {
    const seenKeys: string[] = [];
    state.limiters.hitSpy = async (k) => {
      seenKeys.push(k);
      return { ok: false, retryAfterMs: 12_000 };
    };
    const res = await callGet("/api/v1/entries/automatic", KEY_ONE);
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("12");
    expect(await res.json()).toMatchObject({ code: "rate_limited" });
    expect(seenKeys).toEqual([`factory_api:${tenants.factories.one}`]);
  });
});

describe("query validation", () => {
  test.each([
    ["/api/v1/weighments/manual?mode=automatic", "Unknown parameter: mode."],
    ["/api/v1/entries/manual?search=OD02", "Unknown parameter: search."],
    ["/api/v1/entries/manual?in_center_id=1", "Unknown parameter: in_center_id."],
    ["/api/v1/weighments/manual?center_id=1", "Unknown parameter: center_id."],
    ["/api/v1/entries/manual?sort=newest", "sort must be asc or desc."],
    ["/api/v1/entries/manual?page=0", "page must be a whole number from 1."],
    ["/api/v1/entries/manual?page_size=500", "page_size must be a whole number from 1 to 100."],
    ["/api/v1/entries/manual?page_size=2.5", "page_size must be a whole number from 1 to 100."],
    ["/api/v1/entries/manual?to=yesterday", expect.stringMatching(/^to must be an ISO/)],
    [
      "/api/v1/entries/manual?type=in,sideways",
      "type must be a comma-separated list of: in, out, void.",
    ],
    ["/api/v1/weighments/manual?type=in", expect.stringMatching(/^type must be .* inbound/)],
    [
      "/api/v1/entries/manual?center_id=1,x",
      "center_id must be a comma-separated list of up to 100 ids.",
    ],
    ["/api/v1/entries/manual?id=0x10", "id must be a comma-separated list of up to 100 ids."],
    [
      `/api/v1/entries/manual?id=${Array.from({ length: 101 }, (_, i) => i + 1).join(",")}`,
      "id must be a comma-separated list of up to 100 ids.",
    ],
    [
      "/api/v1/entries/manual?vehicle_number=*",
      "vehicle_number must hold at least one letter or digit.",
    ],
    [
      "/api/v1/entries/manual?sort=asc&sort=desc",
      expect.stringMatching(/^sort was sent more than once/),
    ],
  ])("%s is a 400 that says what is wrong", async (path, error) => {
    const response = await callGet(path);
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ error, code: "invalid_parameter" });
  });

  test("a vehicle_number that is not empty after sanitising is accepted, as upstream", async () => {
    const response = await callGet("/api/v1/entries/manual?vehicle_number=-");
    expect(response.status).toBe(200);
  });
});

describe("endpoints and factory isolation", () => {
  test("lists are scoped to the key's factory across all 4 endpoints", async () => {
    const in1 = insertAutoEntry(
      tenants.centers.oneA,
      "OD02AB1111",
      18000,
      "in",
      "2026-12-10T08:00:00.000Z",
      [`${tenants.factories.one}/in-1.jpg`],
    );
    const out1 = insertAutoEntry(
      tenants.centers.oneB,
      "OD02AB1111",
      7000,
      "out",
      "2026-12-10T09:00:00.000Z",
      [`${tenants.factories.one}/out-1.jpg`],
    );
    const w1 = insertAutoWeighment(in1, out1, 18000, 7000, "inbound", "2026-12-10T09:00:00.000Z");

    const in2 = insertAutoEntry(
      tenants.centers.two,
      "KA05ZZ9999",
      15000,
      "in",
      "2026-12-11T08:00:00.000Z",
    );
    const out2 = insertAutoEntry(
      tenants.centers.two,
      "KA05ZZ9999",
      5000,
      "out",
      "2026-12-11T09:00:00.000Z",
    );
    insertAutoWeighment(in2, out2, 15000, 5000, "inbound", "2026-12-11T09:00:00.000Z");

    const mIn1 = insertManualEntry(
      tenants.centers.oneA,
      tenants.users.operatorOne,
      "MH12CD2222",
      12000,
      "in",
      "2026-12-10T10:00:00.000Z",
    );
    const mOut1 = insertManualEntry(
      tenants.centers.oneA,
      tenants.users.managerOne,
      "MH12CD2222",
      6000,
      "out",
      "2026-12-10T11:00:00.000Z",
    );
    insertManualWeighment(mIn1, mOut1, 12000, 6000, "inbound", "2026-12-10T11:00:00.000Z");

    const mIn2 = insertManualEntry(
      tenants.centers.two,
      tenants.users.adminTwo,
      "KA05XY8888",
      9000,
      "in",
      "2026-12-12T10:00:00.000Z",
    );

    const autoW = await callGet("/api/v1/weighments/automatic", KEY_ONE);
    expect(autoW.status).toBe(200);
    expect(autoW.headers.get("cache-control")).toBe("private, no-store");
    const autoWBody = (await autoW.json()) as ListPage;
    expect(autoWBody).toMatchObject({ total_count: 1, page: 1, page_size: 50, total_pages: 1 });
    expect(autoWBody.data.map((r) => r.id)).toEqual([w1]);
    expect(autoWBody.data[0].in.images).toEqual([
      `http://api.test/api/photos/${tenants.factories.one}/in-1.jpg`,
    ]);

    const autoE = await getJson("/api/v1/entries/automatic", KEY_ONE);
    expect(autoE.data.map((r) => r.id)).toEqual([out1, in1]);

    const manW = await getJson("/api/v1/weighments/manual", KEY_ONE);
    expect(manW.data).toHaveLength(1);
    expect(manW.data[0].in.entered_by).toEqual({
      name: `User ${tenants.users.operatorOne}`,
      role: "operator",
    });

    const manE2 = await getJson("/api/v1/entries/manual", KEY_TWO);
    expect(manE2.data.map((r) => r.id)).toEqual([mIn2]);
  });

  test("sort, pagination, date range, vehicle_number, type and id filters work end-to-end", async () => {
    const e1 = insertAutoEntry(
      tenants.centers.oneA,
      "OD02AB1111",
      5000,
      "in",
      "2026-12-01T10:00:00.000Z",
    );
    const e2 = insertAutoEntry(
      tenants.centers.oneB,
      "OD02CD2222",
      6000,
      "void",
      "2026-12-14T23:30:00.000Z",
    );
    const e3 = insertAutoEntry(
      tenants.centers.oneA,
      "MH12ZZ3333",
      7000,
      "in",
      "2026-12-15T01:00:00.000Z",
    );

    const asc = await getJson("/api/v1/entries/automatic?sort=asc&page=2&page_size=2", KEY_ONE);
    expect(asc).toMatchObject({ total_count: 3, page: 2, page_size: 2, total_pages: 2 });
    expect(asc.data.map((r) => r.id)).toEqual([e3]);

    // Date-only `to` covers the full UTC day, excluding e3 on 2026-12-15.
    const ranged = await getJson(
      `/api/v1/entries/automatic?from=2026-12-01&to=2026-12-14&type=in,void&center_id=${tenants.centers.oneA},${tenants.centers.oneB}`,
      KEY_ONE,
    );
    expect(ranged.data.map((r) => r.id)).toEqual([e2, e1]);

    // vehicle_number matches plates only, not center names ("Center One A").
    const byCenterText = await getJson("/api/v1/entries/automatic?vehicle_number=Center", KEY_ONE);
    expect(byCenterText.data).toEqual([]);

    const byPlate = await getJson("/api/v1/entries/automatic?vehicle_number=od02ab", KEY_ONE);
    expect(byPlate.data.map((r) => r.id)).toEqual([e1]);

    // Without `to`, future-dated rows after request time are excluded.
    vi.useFakeTimers({ now: new Date("2026-12-14T12:00:00.000Z"), toFake: ["Date"] });
    try {
      const upToNow = await getJson("/api/v1/entries/automatic", KEY_ONE);
      expect(upToNow.data.map((r) => r.id)).toEqual([e1]);
    } finally {
      vi.useRealTimers();
    }

    // Page past end returns empty data with real total_count.
    const pastEnd = await getJson("/api/v1/entries/automatic?page=9", KEY_ONE);
    expect(pastEnd).toEqual({
      data: [],
      total_count: 3,
      page: 9,
      page_size: 50,
      total_pages: 1,
    });
  });

  test("timezone offset bounds and type=split on automatic weighments work accurately", async () => {
    const sIn = insertAutoEntry(
      tenants.centers.oneA,
      "OD02SP1111",
      15000,
      "in",
      "2026-12-14T00:00:00.000Z",
    );
    const sOut = insertAutoEntry(
      tenants.centers.oneB,
      "OD02SP1111",
      6000,
      "out",
      "2026-12-14T02:00:00.000Z",
    );
    const sw = insertAutoWeighment(sIn, sOut, 15000, 6000, "split", "2026-12-14T04:00:00.000Z");

    // 2026-12-14T09:30:00+05:30 === 2026-12-14T04:00:00.000Z (inclusive)
    const hit = await getJson(
      "/api/v1/weighments/automatic?type=split&to=2026-12-14T09:30:00%2B05:30",
      KEY_ONE,
    );
    expect(hit.data.map((r) => r.id)).toEqual([sw]);

    // One millisecond earlier excludes sw.
    const miss = await getJson(
      "/api/v1/weighments/automatic?type=split&to=2026-12-14T09:29:59%2B05:30",
      KEY_ONE,
    );
    expect(miss.data).toEqual([]);
  });
});

describe("factory x-api-key photo access", () => {
  test("GET /api/photos/<factoryId>/<file> accepts owning factory key and hides other factories", async () => {
    const key1 = `${tenants.factories.one}/in-1.jpg`;
    const key2 = `${tenants.factories.two}/in-2.jpg`;
    state.objects.set(key1, { body: "img-one", etag: '"1"' });
    state.objects.set(key2, { body: "img-two", etag: '"2"' });

    const own = await callPhotosGet(
      new Request(`http://api.test/api/photos/${key1}`, {
        headers: { "CF-Connecting-IP": "10.9.0.1", "x-api-key": KEY_ONE },
      }),
      key1,
    );
    expect(own.status).toBe(200);
    expect(await own.text()).toBe("img-one");

    const otherFactory = await callPhotosGet(
      new Request(`http://api.test/api/photos/${key2}`, {
        headers: { "CF-Connecting-IP": "10.9.0.1", "x-api-key": KEY_ONE },
      }),
      key2,
    );
    expect(otherFactory.status).toBe(404);

    const wrongKey = await callPhotosGet(
      new Request(`http://api.test/api/photos/${key1}`, {
        headers: { "CF-Connecting-IP": "10.9.0.1", "x-api-key": "0".repeat(64) },
      }),
      key1,
    );
    expect(wrongKey.status).toBe(401);
    expect(wrongKey.headers.get("www-authenticate")).toBe('ApiKey header="x-api-key"');

    // Session auth continues working without x-api-key.
    state.user = { id: tenants.users.operatorOne, factoryId: tenants.factories.one };
    const bySession = await callPhotosGet(new Request(`http://api.test/api/photos/${key1}`), key1);
    expect(bySession.status).toBe(200);
  });
});
