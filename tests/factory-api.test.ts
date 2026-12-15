import { beforeEach, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";
import { sha256Hex } from "../lib/auth/hash.ts";
import type { AutomaticEntry, ManualEntry } from "../lib/schemas/entries/index.ts";
import type { AutomaticWeighment, ManualWeighment } from "../lib/schemas/weighments/index.ts";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const FACTORY_KEY = "f".repeat(64);
const FACTORY = { id: 7, name: "Test Factory" };

/** Every call made on a supabase query, in order, per table. */
const calls: { table: string; method: string; args: unknown[] }[] = [];
let viewRows: unknown[] = [];
let viewCount = 0;
/** The error the page read returns, such as PostgREST's PGRST103 for a page past the end. */
let pageError: { code: string; message: string } | null = null;

function query(table: string) {
  // Awaited as is, the builder is a count-only read (head: true), as supabase's own builder is.
  const builder = Promise.resolve({
    data: null,
    count: viewCount,
    error: null,
  }) as Promise<unknown> & Record<string, unknown>;
  for (const method of ["select", "eq", "in", "gte", "lte", "lt", "ilike", "order"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push({ table, method, args });
      return builder;
    };
  }
  // A page read ends with range(), which the route awaits.
  builder.range = async (...args: unknown[]) => {
    calls.push({ table, method: "range", args });
    return pageError
      ? { data: null, count: null, error: pageError }
      : { data: viewRows, count: viewCount, error: null };
  };
  builder.maybeSingle = async () => {
    const keyHash = calls.findLast((c) => c.table === table && c.method === "eq")?.args[1];
    return { data: keyHash === sha256Hex(FACTORY_KEY) ? FACTORY : null, error: null };
  };
  return builder;
}

vi.mock("@/lib/supabase", () => ({ supabase: { from: (table: string) => query(table) } }));

const routes = {
  "/api/v1/weighments/automatic": await import("../app/api/v1/weighments/automatic/route.ts"),
  "/api/v1/weighments/manual": await import("../app/api/v1/weighments/manual/route.ts"),
  "/api/v1/entries/automatic": await import("../app/api/v1/entries/automatic/route.ts"),
  "/api/v1/entries/manual": await import("../app/api/v1/entries/manual/route.ts"),
};
/** The route a path is served by, as the app router would pick it. */
const routeFor = (path: string) => routes[path.split("?")[0] as keyof typeof routes];
const GET_ = (request: Request) => routeFor(new URL(request.url).pathname).GET(request);
const { toPublicEntry, toPublicWeighment } = await import("../lib/api/factory-api/serialize.ts");
const { factoryKeyFailureLimiter } = await import("../lib/rate-limit/index.ts");

let ip = 0;
const get = (path: string, key: string | null = FACTORY_KEY) =>
  new Request(`http://localhost${path}`, {
    headers: { "x-forwarded-for": `10.7.0.${++ip}`, ...(key ? { "x-api-key": key } : {}) },
  });

const viewCalls = (method: string) =>
  calls.filter((c) => c.table.endsWith("_view") && c.method === method);

beforeEach(() => {
  calls.length = 0;
  viewRows = [];
  viewCount = 0;
  pageError = null;
});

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
  actor_id: 5,
  actor_name: "Asha",
  actor_username: "asha",
  actor_role: "manager" as const,
  created_at: "2026-12-14T06:01:00+00:00",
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
  in_time: "2026-12-14T04:12:09+00:00",
  out_time: "2026-12-14T05:40:51+00:00",
  in_center_id: 3,
  in_center_name: "North Gate",
  out_center_id: 4,
  out_center_name: "South Gate",
  in_images: ["https://img/in.jpg"],
  out_images: ["https://img/out.jpg"],
  images: ["https://img/in.jpg", "https://img/out.jpg"],
  changes: [change],
  created_at: "2026-12-14T05:40:51+00:00",
  updated_at: "2026-12-14T06:01:00+00:00",
  in_entry_created_at: "2026-12-14T04:12:09+00:00",
  in_entry_updated_at: "2026-12-14T04:12:09+00:00",
  out_entry_created_at: "2026-12-14T05:40:51+00:00",
  out_entry_updated_at: "2026-12-14T05:40:51+00:00",
};

const manualWeighment: ManualWeighment = {
  ...automaticWeighment,
  in_creator_id: 9,
  in_creator_name: "Ravi Kumar",
  in_creator_username: "ravi",
  in_creator_role: "operator",
  out_creator_id: 10,
  out_creator_name: "Mina",
  out_creator_username: "mina",
  out_creator_role: "manager",
  in_entry_updated_at: "2026-12-14T04:12:09+00:00",
  out_entry_updated_at: "2026-12-14T05:40:51+00:00",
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
  weighment_created_at: "2026-12-14T05:40:51+00:00",
  weighment_updated_at: "2026-12-14T06:01:00+00:00",
  linked_entry_created_at: "2026-12-14T04:12:09+00:00",
  linked_entry_updated_at: "2026-12-14T04:12:09+00:00",
  linked_entry_vehicle_number: "OD02AB1234",
  linked_entry_weight: 18450,
  linked_entry_center_id: 3,
  linked_entry_center_name: "North Gate",
  images: ["https://img/out.jpg"],
  changes: [],
  created_at: "2026-12-14T05:40:51+00:00",
  updated_at: "2026-12-14T05:40:51+00:00",
  weighment: automaticWeighment,
};

const unpairedManualEntry: ManualEntry = {
  ...automaticEntry,
  weighment_id: null,
  weighment_type: null,
  linked_entry_id: null,
  weighment_created_at: null,
  weighment_updated_at: null,
  linked_entry_created_at: null,
  linked_entry_updated_at: null,
  linked_entry_vehicle_number: null,
  linked_entry_weight: null,
  linked_entry_center_id: null,
  linked_entry_center_name: null,
  type: "in",
  creator_id: 9,
  creator_name: "Ravi Kumar",
  creator_username: "ravi",
  creator_role: "operator",
  weighment: null,
};

const HIDDEN_KEYS =
  /"(factory_id|creator_id|creator_username|actor_id|actor_username|in_creator_username|in_entry_updated_at|linked_entry)"/;

const reading = (
  id: number,
  time: string,
  weight: number,
  center: [number, string],
  image: string,
) => ({
  id,
  time,
  weight,
  center: { id: center[0], name: center[1] },
  images: [image],
  entered_by: null,
});

const weighmentBody = {
  id: 412,
  mode: "automatic",
  type: "inbound",
  vehicle_number: "OD02AB1234",
  gross: 18450,
  tare: 7210,
  net: 11240,
  in: reading(901, "2026-12-14T04:12:09+00:00", 18450, [3, "North Gate"], "https://img/in.jpg"),
  out: reading(917, "2026-12-14T05:40:51+00:00", 7210, [4, "South Gate"], "https://img/out.jpg"),
};

test("a weighment is nested by side and drops internal fields", () => {
  const record = toPublicWeighment(automaticWeighment, "automatic");
  expect(record).toEqual({
    ...weighmentBody,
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
        created_at: "2026-12-14T06:01:00+00:00",
      },
    ],
    created_at: "2026-12-14T05:40:51+00:00",
    updated_at: "2026-12-14T06:01:00+00:00",
  });
  expect(JSON.stringify(record)).not.toMatch(HIDDEN_KEYS);
});

test("a split weighment keeps its type and its changes say where each entry went", () => {
  const record = toPublicWeighment(
    {
      ...automaticWeighment,
      type: "split",
      vehicle_number: "OD02AB1284",
      changes: [
        {
          ...change,
          weighment_id: 412,
          new_weighment_id: 430,
          old_vehicle_number: "OD02AB1234",
          new_vehicle_number: "OD02AB9999",
        },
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
  );
  expect(record.type).toBe("split");
  expect(record.vehicle_number).toBe("OD02AB1284");
  expect(record.changes.map((c) => [c.action, c.weighment_id, c.new_weighment_id])).toEqual([
    ["plate_correction", 412, 430],
    ["split", 412, null],
  ]);
  expect(record.changes[1]).toMatchObject({
    entry_id: 917,
    entry_type: "out",
    old_vehicle_number: null,
    new_vehicle_number: null,
  });
  expect(JSON.stringify(record)).not.toMatch(HIDDEN_KEYS);
});

test("a manual weighment says who entered each side", () => {
  const record = toPublicWeighment(manualWeighment, "manual");
  expect(record.in.entered_by).toEqual({ name: "Ravi Kumar", role: "operator" });
  expect(record.out.entered_by).toEqual({ name: "Mina", role: "manager" });
  expect(JSON.stringify(record)).not.toMatch(HIDDEN_KEYS);
});

test("an entry carries its weighment in the same shape as the weighments list, without history", () => {
  const record = toPublicEntry(automaticEntry, "automatic");
  expect(record).toEqual({
    id: 917,
    mode: "automatic",
    type: "out",
    vehicle_number: "OD02AB1234",
    weight: 7210,
    center: { id: 4, name: "South Gate" },
    images: ["https://img/out.jpg"],
    entered_by: null,
    weighment: {
      ...weighmentBody,
      created_at: "2026-12-14T05:40:51+00:00",
      updated_at: "2026-12-14T06:01:00+00:00",
    },
    changes: [],
    created_at: "2026-12-14T05:40:51+00:00",
    updated_at: "2026-12-14T05:40:51+00:00",
  });
  expect(JSON.stringify(record)).not.toMatch(HIDDEN_KEYS);
});

test("an unpaired manual entry has no weighment and says who entered it", () => {
  const record = toPublicEntry(unpairedManualEntry, "manual");
  expect(record.weighment).toBeNull();
  expect(record.entered_by).toEqual({ name: "Ravi Kumar", role: "operator" });
  expect(JSON.stringify(record)).not.toMatch(HIDDEN_KEYS);
});

test("a missing or wrong key is a 401 with a code, a challenge and no caching", async () => {
  const missing = await GET_(get("/api/v1/weighments/automatic", null));
  expect(missing.status).toBe(401);
  expect(missing.headers.get("www-authenticate")).toBe('ApiKey header="x-api-key"');
  expect(missing.headers.get("cache-control")).toBe("private, no-store");
  expect(await missing.json()).toEqual({
    error: "Send the factory's API key in the x-api-key header.",
    code: "unauthorized",
  });
  const wrong = await GET_(get("/api/v1/weighments/automatic", "a".repeat(64)));
  expect(wrong.status).toBe(401);
  expect((await wrong.json()).error).toBe("The API key is not valid.");
  expect(viewCalls("select")).toHaveLength(0);
});

test("an address that keeps sending wrong keys is blocked before any lookup", async () => {
  const headers = { "x-forwarded-for": "10.8.0.1", "x-api-key": "b".repeat(64) };
  const request = () => new Request("http://localhost/api/v1/entries/manual", { headers });
  for (let i = 0; i < factoryKeyFailureLimiter.memory.points; i++) {
    await GET_(request());
  }
  calls.length = 0;
  const blocked = await GET_(request());
  expect(blocked.status).toBe(429);
  expect(blocked.headers.get("retry-after")).toMatch(/^\d+$/);
  expect((await blocked.json()).code).toBe("rate_limited");
  expect(calls).toHaveLength(0);
});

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
  const response = await routeFor(path).GET(get(path));
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error, code: "invalid_parameter" });
  expect(viewCalls("select")).toHaveLength(0);
});

test("each mode reads its own view, scoped to the key's factory, newest first", async () => {
  viewRows = [automaticWeighment];
  viewCount = 1;
  const response = await GET_(get("/api/v1/weighments/automatic"));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(viewCalls("select")[0]).toEqual({
    table: "automatic_weighments_view",
    method: "select",
    args: ["*", { count: "exact", head: false }],
  });
  expect(viewCalls("eq")).toContainEqual({
    table: "automatic_weighments_view",
    method: "eq",
    args: ["factory_id", FACTORY.id],
  });
  expect(viewCalls("order").map((c) => c.args)).toEqual([
    ["created_at", { ascending: false }],
    ["id", { ascending: false }],
  ]);
  expect(viewCalls("range")[0]?.args).toEqual([0, 49]);
  expect(await response.json()).toEqual({
    data: [toPublicWeighment(automaticWeighment, "automatic")],
    total_count: 1,
    page: 1,
    page_size: 50,
    total_pages: 1,
  });

  calls.length = 0;
  viewRows = [unpairedManualEntry];
  const entries = await GET_(get("/api/v1/entries/manual"));
  expect(viewCalls("select")[0]?.table).toBe("manual_entries_view");
  expect(viewCalls("eq")).toContainEqual({
    table: "manual_entries_view",
    method: "eq",
    args: ["factory_id", FACTORY.id],
  });
  expect((await entries.json()).data).toEqual([toPublicEntry(unpairedManualEntry, "manual")]);
});

test("sort=asc lists oldest first; page and page_size pick the range", async () => {
  viewCount = 120;
  const body = await (
    await GET_(get("/api/v1/entries/automatic?sort=asc&page=3&page_size=20"))
  ).json();
  expect(viewCalls("order").map((c) => c.args)).toEqual([
    ["created_at", { ascending: true }],
    ["id", { ascending: true }],
  ]);
  expect(viewCalls("range")[0]?.args).toEqual([40, 59]);
  expect(body).toMatchObject({ total_count: 120, page: 3, page_size: 20, total_pages: 6 });
});

test("without to the list ends now; without from it has no start", async () => {
  vi.useFakeTimers({ now: new Date("2026-12-14T12:00:00Z"), toFake: ["Date"] });
  try {
    await GET_(get("/api/v1/entries/automatic"));
  } finally {
    vi.useRealTimers();
  }
  expect(viewCalls("lte").map((c) => c.args)).toEqual([["created_at", "2026-12-14T12:00:00.000Z"]]);
  expect(viewCalls("gte")).toHaveLength(0);
});

test("filters narrow the list; a date-only to covers that whole UTC day", async () => {
  await GET_(
    get(
      "/api/v1/entries/automatic?from=2026-12-01&to=2026-12-14&type=in,void&center_id=3,4&vehicle_number=od02",
    ),
  );
  const filters = calls
    .filter((c) => c.table === "automatic_entries_view")
    .map((c) => [c.method, ...c.args]);
  expect(filters).toContainEqual(["gte", "created_at", "2026-12-01T00:00:00Z"]);
  expect(filters).toContainEqual(["lt", "created_at", "2026-12-15T00:00:00.000Z"]);
  expect(filters).toContainEqual(["in", "type", ["in", "void"]]);
  expect(filters).toContainEqual(["in", "center_id", [3, 4]]);
  expect(filters).toContainEqual(["ilike", "vehicle_number", "%od02%"]);
});

test("a date-time to is used as sent", async () => {
  await GET_(get("/api/v1/weighments/manual?to=2026-12-14T05:30:00Z"));
  expect(viewCalls("lte").map((c) => c.args)).toEqual([["created_at", "2026-12-14T05:30:00Z"]]);
});

test("a page past the end is empty and still gives the total", async () => {
  pageError = { code: "PGRST103", message: "Requested range not satisfiable" };
  viewCount = 7;
  const response = await GET_(get("/api/v1/entries/manual?page=9"));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    data: [],
    total_count: 7,
    page: 9,
    page_size: 50,
    total_pages: 1,
  });
  // The total is a count-only read over the same factory and filters.
  const selects = viewCalls("select");
  expect(selects.at(-1)?.args).toEqual(["*", { count: "exact", head: true }]);
  expect(viewCalls("eq").at(-1)?.args).toEqual(["factory_id", FACTORY.id]);
  expect(viewCalls("lte")).toHaveLength(2);
});

test("the proxy lets factory GETs under /api/v1 through to the route, which checks the key", async () => {
  const { isFactoryApi } = await import("../lib/proxy/routes.ts");
  for (const path of [
    "weighments/automatic",
    "weighments/manual",
    "entries/automatic",
    "entries/manual",
  ]) {
    expect(isFactoryApi(new NextRequest(`http://localhost/api/v1/${path}`))).toBe(true);
  }
  expect(
    isFactoryApi(new NextRequest("http://localhost/api/v1/entries/manual", { method: "POST" })),
  ).toBe(false);
  // The mode is part of the path: the bare lists no longer exist.
  expect(isFactoryApi(new NextRequest("http://localhost/api/v1/weighments"))).toBe(false);
  expect(isFactoryApi(new NextRequest("http://localhost/api/v10/entries"))).toBe(false);
  expect(isFactoryApi(new NextRequest("http://localhost/api/v1/anything"))).toBe(false);
  expect(isFactoryApi(new NextRequest("http://localhost/api/weighments/automatic"))).toBe(false);
});
