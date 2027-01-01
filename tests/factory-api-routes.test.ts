import { beforeEach, expect, test, vi } from "vitest";
import { sha256Hex } from "../lib/auth/hash.ts";
import { automaticWeighment, unpairedManualEntry } from "./helpers/factory-api-records.ts";
import { freshIp } from "./helpers/requests.ts";

const FACTORY_KEY = "f".repeat(64);
const FACTORY = { id: 7, name: "Test Factory" };

/** Every call made on a supabase query, in order, per table. */
const calls: { table: string; method: string; args: unknown[] }[] = [];
let viewRows: { id: number; updated_at: string }[] = [];
/** What the read of the page's ids found, when a record has changed by the time its row is read. */
let pageRows: typeof viewRows | null = null;
let viewCount = 0;
/** The error the page read returns, such as PostgREST's PGRST103 for a page past the end. */
let pageError: { code: string; message: string } | null = null;

function query(table: string) {
  // Awaited as is, the builder is the read of a page's rows by id, which come back in any order,
  // or a count-only read (head: true).
  const builder = Promise.resolve({
    data: viewRows.toReversed(),
    count: viewCount,
    error: null,
  }) as Promise<unknown> & Record<string, unknown>;
  for (const method of ["select", "eq", "in", "gte", "lte", "ilike", "order"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push({ table, method, args });
      return builder;
    };
  }
  // The read of a page's ids ends with range(), which the route awaits.
  builder.range = async (...args: unknown[]) => {
    calls.push({ table, method: "range", args });
    return pageError
      ? { data: null, count: null, error: pageError }
      : {
          data: (pageRows ?? viewRows).map(({ id, updated_at }) => ({ id, updated_at })),
          count: viewCount,
          error: null,
        };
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
const { factoryAddressFailureLimiter, factoryKeyFailureLimiter } =
  await import("../lib/rate-limit/index.ts");

const get = (path: string, key: string | null = FACTORY_KEY) =>
  new Request(`http://localhost${path}`, {
    headers: { "x-forwarded-for": freshIp("10.7.0"), ...(key ? { "x-api-key": key } : {}) },
  });

const viewCalls = (method: string) =>
  calls.filter((c) => c.table.endsWith("_view") && c.method === method);

beforeEach(() => {
  calls.length = 0;
  viewRows = [];
  pageRows = null;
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

test("a wrong key sent again and again is blocked, and other callers on its network are not", async () => {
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

  // Another system behind the same address, or this one once its key is put right.
  const rightKey = { ...headers, "x-api-key": FACTORY_KEY };
  const served = await serve(
    new Request("http://localhost/api/v1/entries/manual", { headers: rightKey }),
  );
  expect(served.status).toBe(200);
});

test("an address that keeps changing its wrong key is blocked before any lookup", async () => {
  const send = (key: string) =>
    serve(
      new Request("http://localhost/api/v1/entries/manual", {
        headers: { "x-forwarded-for": "10.8.0.2", "x-api-key": key },
      }),
    );
  for (let i = 0; i < factoryAddressFailureLimiter.memory.points; i++) {
    expect((await send(i.toString(16).padStart(64, "0"))).status).toBe(401);
  }
  calls.length = 0;
  expect((await send("f".repeat(64))).status).toBe(429);
  expect(calls).toHaveLength(0);
});

test("malformed keys share one count, whatever they say", async () => {
  const send = (key: string) =>
    serve(
      new Request("http://localhost/api/v1/entries/manual", {
        headers: { "x-forwarded-for": "10.8.0.3", "x-api-key": key },
      }),
    );
  for (let i = 0; i < factoryKeyFailureLimiter.memory.points; i++) {
    expect((await send(`not-a-key-${i}`)).status).toBe(401);
  }
  expect((await send("not-a-key")).status).toBe(429);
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
  ["/api/v1/entries/manual?from=0000-01-01", "from must be in 1970 or later."],
  [
    "/api/v1/entries/manual?to=2026-12-14T05:30:00%2B23:00",
    "to must have a UTC offset under 16 hours.",
  ],
  ["/api/v1/entries/manual?from=2026-12-31&to=2026-01-01", "from must not be after to."],
  [
    "/api/v1/entries/manual?from=2026-12-14T00:00:00-05:00&to=2026-12-14T04:00:00Z",
    "from must not be after to.",
  ],
  // Pairing or splitting an entry leaves its updated_at alone, so the entries lists can't offer it.
  ["/api/v1/entries/automatic?updated_from=2026-12-14", "Unknown parameter: updated_from."],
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
  // The page is found by ids alone, so the skipped rows don't build their photos and changes.
  expect(viewCalls("select")[0]?.args).toEqual(["id, updated_at", { count: "exact", head: false }]);
  expect(viewCalls("in")[0]?.args).toEqual(["id", [automaticWeighment.id]]);
  expect(viewCalls("select")[1]).toEqual({
    table: "automatic_weighments_view",
    method: "select",
    args: [
      "id, type, vehicle_number, gross, tare, net, in_entry_id, in_time, in_weight, in_center_id, in_center_name, in_images, out_entry_id, out_time, out_weight, out_center_id, out_center_name, out_images, changes, created_at, updated_at",
    ],
  });
  // Both reads are limited to the factory.
  expect(viewCalls("eq")).toEqual(
    Array.from({ length: 2 }, () => ({
      table: "automatic_weighments_view",
      method: "eq",
      args: ["factory_id", FACTORY.id],
    })),
  );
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
      "/api/v1/entries/automatic?from=2026-12-01&to=2026-12-14&type=in,void&center_id=3,4&vehicle_number=od-02%20ab",
    ),
  );
  const filters = calls
    .filter((c) => c.table === "automatic_entries_view")
    .map((c) => [c.method, ...c.args]);
  expect(filters).toContainEqual(["gte", "created_at", "2026-12-01T00:00:00Z"]);
  expect(filters).toContainEqual(["lte", "created_at", "2026-12-14T23:59:59.999999Z"]);
  expect(filters).toContainEqual(["in", "type", ["in", "void"]]);
  expect(filters).toContainEqual(["in", "center_id", [3, 4]]);
  expect(filters).toContainEqual(["ilike", "vehicle_number", "%OD02AB%"]);
});

test("a date-time to is used as sent", async () => {
  await serve(get("/api/v1/weighments/manual?to=2026-12-14T05:30:00Z"));
  expect(viewCalls("lte").map((c) => c.args)).toEqual([["created_at", "2026-12-14T05:30:00Z"]]);
});

test("a one-day range is not a reversed one", async () => {
  const response = await serve(
    get("/api/v1/entries/manual?from=2026-12-14T18:00:00Z&to=2026-12-14"),
  );
  expect(response.status).toBe(200);
});

test("rows keep the page's order, however the read by id returns them", async () => {
  viewRows = [3, 1, 2].map((id) => ({ ...automaticWeighment, id }));
  const { data } = await (await serve(get("/api/v1/weighments/automatic"))).json();
  expect(data.map((row: { id: number }) => row.id)).toEqual([3, 1, 2]);
});

test("updated_from lists every weighment changed since, in the order they changed", async () => {
  await serve(
    get("/api/v1/weighments/automatic?updated_from=2026-12-14T05:30:00.123456Z&sort=asc"),
  );
  expect(viewCalls("gte").map((c) => c.args)).toEqual([
    ["updated_at", "2026-12-14T05:30:00.123456Z"],
  ]);
  expect(viewCalls("lte")).toHaveLength(0);
  expect(viewCalls("order").map((c) => c.args)).toEqual([
    ["updated_at", { ascending: true }],
    ["id", { ascending: true }],
  ]);
});

test("from and to still limit created_at next to updated_from", async () => {
  await serve(
    get("/api/v1/weighments/manual?updated_from=2026-12-14&from=2026-12-01&to=2026-12-02"),
  );
  expect(viewCalls("gte").map((c) => c.args)).toEqual([
    ["updated_at", "2026-12-14T00:00:00Z"],
    ["created_at", "2026-12-01T00:00:00Z"],
  ]);
  expect(viewCalls("lte").map((c) => c.args)).toEqual([
    ["created_at", "2026-12-02T23:59:59.999999Z"],
  ]);
});

// Its new updated_at is past records the caller hasn't read, and callers continue from the last one.
test("a weighment that changes while an updated_from page is read waits for its new place", async () => {
  const [first, second] = [1, 2].map((id) => ({ ...automaticWeighment, id }));
  pageRows = [first, second];
  viewRows = [first, { ...second, updated_at: "2026-12-14T09:00:00+00:00" }];
  const idsOf = async (path: string) =>
    (await (await serve(get(path))).json()).data.map((row: { id: number }) => row.id);
  expect(await idsOf("/api/v1/weighments/automatic?updated_from=2026-12-14")).toEqual([1]);
  expect(await idsOf("/api/v1/weighments/automatic")).toEqual([1, 2]);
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
