import { beforeEach, expect, test, vi } from "vitest";
import { sha256Hex } from "../lib/auth/hash.ts";
import { automaticWeighment, unpairedManualEntry } from "./helpers/factory-api-records.ts";
import { freshIp } from "./helpers/requests.ts";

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
  for (const method of ["select", "eq", "in", "gte", "lte", "ilike", "order"]) {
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
const serve = (request: Request) => routeFor(new URL(request.url).pathname).GET(request);
const { toPublicEntry, toPublicWeighment } = await import("../lib/api/factory-api/serialize.ts");
const { factoryKeyFailureLimiter } = await import("../lib/rate-limit/index.ts");

const get = (path: string, key: string | null = FACTORY_KEY) =>
  new Request(`http://localhost${path}`, {
    headers: { "x-forwarded-for": freshIp("10.7.0"), ...(key ? { "x-api-key": key } : {}) },
  });

const viewCalls = (method: string) =>
  calls.filter((c) => c.table.endsWith("_view") && c.method === method);

beforeEach(() => {
  calls.length = 0;
  viewRows = [];
  viewCount = 0;
  pageError = null;
});
test("a missing or wrong key is a 401 with a code, a challenge and no caching", async () => {
  const missing = await serve(get("/api/v1/weighments/automatic", null));
  expect(missing.status).toBe(401);
  expect(missing.headers.get("www-authenticate")).toBe('ApiKey header="x-api-key"');
  expect(missing.headers.get("cache-control")).toBe("private, no-store");
  expect(await missing.json()).toEqual({
    error: "Send the factory's API key in the x-api-key header.",
    code: "unauthorized",
  });
  const wrong = await serve(get("/api/v1/weighments/automatic", "a".repeat(64)));
  expect(wrong.status).toBe(401);
  expect((await wrong.json()).error).toBe("The API key is not valid.");
  expect(viewCalls("select")).toHaveLength(0);
});

test("an address that keeps sending wrong keys is blocked before any lookup", async () => {
  const headers = { "x-forwarded-for": "10.8.0.1", "x-api-key": "b".repeat(64) };
  const request = () => new Request("http://localhost/api/v1/entries/manual", { headers });
  for (let i = 0; i < factoryKeyFailureLimiter.memory.points; i++) {
    await serve(request());
  }
  calls.length = 0;
  const blocked = await serve(request());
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
  const response = await serve(get(path));
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error, code: "invalid_parameter" });
  expect(viewCalls("select")).toHaveLength(0);
});

test("each mode reads its own view, scoped to the key's factory, newest first", async () => {
  viewRows = [automaticWeighment];
  viewCount = 1;
  const response = await serve(get("/api/v1/weighments/automatic"));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(viewCalls("select")[0]).toEqual({
    table: "automatic_weighments_view",
    method: "select",
    args: [
      "id, type, vehicle_number, gross, tare, net, in_entry_id, in_time, in_weight, in_center_id, in_center_name, in_images, out_entry_id, out_time, out_weight, out_center_id, out_center_name, out_images, changes, created_at, updated_at",
      { count: "exact", head: false },
    ],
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
  const entries = await serve(get("/api/v1/entries/manual"));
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
    await serve(get("/api/v1/entries/automatic?sort=asc&page=3&page_size=20"))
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
    await serve(get("/api/v1/entries/automatic"));
  } finally {
    vi.useRealTimers();
  }
  expect(viewCalls("lte").map((c) => c.args)).toEqual([["created_at", "2026-12-14T12:00:00.000Z"]]);
  expect(viewCalls("gte")).toHaveLength(0);
});

test("filters narrow the list; a date-only to covers that whole UTC day", async () => {
  await serve(
    get(
      "/api/v1/entries/automatic?from=2026-12-01&to=2026-12-14&type=in,void&center_id=3,4&vehicle_number=od02",
    ),
  );
  const filters = calls
    .filter((c) => c.table === "automatic_entries_view")
    .map((c) => [c.method, ...c.args]);
  expect(filters).toContainEqual(["gte", "created_at", "2026-12-01T00:00:00Z"]);
  expect(filters).toContainEqual(["lte", "created_at", "2026-12-14T23:59:59.999999Z"]);
  expect(filters).toContainEqual(["in", "type", ["in", "void"]]);
  expect(filters).toContainEqual(["in", "center_id", [3, 4]]);
  expect(filters).toContainEqual(["ilike", "vehicle_number", "%od02%"]);
});

test("a date-time to is used as sent", async () => {
  await serve(get("/api/v1/weighments/manual?to=2026-12-14T05:30:00Z"));
  expect(viewCalls("lte").map((c) => c.args)).toEqual([["created_at", "2026-12-14T05:30:00Z"]]);
});

test("a page past the end is empty and still gives the total", async () => {
  pageError = { code: "PGRST103", message: "Requested range not satisfiable" };
  viewCount = 7;
  const response = await serve(get("/api/v1/entries/manual?page=9"));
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
