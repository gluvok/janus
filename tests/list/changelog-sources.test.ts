import type { DatabaseSync } from "node:sqlite";

import { expect, test, vi } from "vitest";

import { changelogSchema } from "@/schemas/changelog";
import { runList } from "@/server/list/engine";
import { automaticChangelogsSource } from "@/server/list/sources/automatic-changelogs";
import { manualChangelogsSource } from "@/server/list/sources/manual-changelogs";

import { openListDb, seedEntries } from "./drizzle-d1";

const route = vi.hoisted(() => ({
  db: null as unknown,
  user: null as Record<string, unknown> | null,
  hits: [] as string[],
}));

vi.mock("void", () => ({ defineHandler: (handler: unknown) => handler }));
vi.mock("void/auth", () => ({
  requireAuth: () => {
    if (!route.user) throw Object.assign(new Error("Unauthorized"), { status: 401 });
    return route.user;
  },
}));
vi.mock("void/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("void/db")>()),
  get db() {
    return route.db;
  },
}));
vi.mock("../../durable-objects/rate-limit", () => ({
  RateLimit: {
    get: (name: string) => ({
      hit: async () => {
        route.hits.push(name);
        return { ok: true, retryAfterMs: 0 };
      },
    }),
  },
}));

const routes = {
  automatic: (await import("../../routes/api/changelogs/automatic")).GET,
  manual: (await import("../../routes/api/changelogs/manual")).GET,
};

const PLATES = ["MH12AB1234", "KA01CD5678", "DL3CAF0001"] as const;

/** Manual twin of seedEntries: factory one gets entries 1-4, factory two entry 5. */
function seedManual(sqlite: DatabaseSync, centers: { oneA: number; oneB: number; two: number }) {
  const insert = sqlite.prepare(
    `INSERT INTO manual_entries (center_id, creator_id, vehicle_number, weight, type, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const rows = [
    { center: centers.oneA, creator: "operator-1", plate: PLATES[0], weight: 1000, type: "in" },
    { center: centers.oneB, creator: "operator-1", plate: PLATES[0], weight: 400, type: "out" },
    { center: centers.oneA, creator: "operator-1", plate: PLATES[1], weight: 700, type: "in" },
    { center: centers.oneB, creator: "manager-1", plate: PLATES[2], weight: 650, type: "in" },
    { center: centers.two, creator: "admin-2", plate: PLATES[0], weight: 500, type: "in" },
  ];
  rows.forEach(({ center, creator, plate, weight, type }, i) => {
    insert.run(center, creator, plate, weight, type, `2026-12-14T0${i + 1}:00:00.000Z`);
  });
  sqlite.exec(`
    INSERT INTO manual_weighments (in_entry_id, out_entry_id, gross, tare, type)
      VALUES (1, 2, 1000, 400, 'inbound');
    INSERT INTO manual_changelogs
      (entry_id, weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id, created_at) VALUES
      (1, 1, 'plate_correction', 'in', 'MH12AB0000', 'MH12AB1234', 'typo in the plate', 'manager-1', '2026-12-14T09:00:00.000Z'),
      (3, NULL, 'void', 'in', NULL, NULL, 'duplicate reading', 'admin-1', '2026-12-14T10:00:00.000Z'),
      (5, NULL, 'void', 'in', NULL, NULL, 'other factory log', 'admin-2', '2026-12-14T11:00:00.000Z');`);
}

function open() {
  const { db, sqlite } = openListDb();
  const tenants = seedEntries(sqlite);
  seedManual(sqlite, tenants.centers);
  // One automatic changelog in factory two, on its entry 13.
  sqlite.exec(`INSERT INTO automatic_changelogs
    (entry_id, weighment_id, action, entry_type, reason, actor_id, created_at)
    VALUES (13, NULL, 'void', 'in', 'other factory log', 'admin-2', '2026-12-14T12:00:00.000Z')`);
  return { db, sqlite, tenants };
}

const ids = (rows: { id: number }[]) => rows.map((row) => row.id);

test("automatic rows match the changelog schema and carry actor, center and the changed entry", async () => {
  const { db, tenants } = open();
  const { data, totalCount } = await runList(
    db,
    automaticChangelogsSource,
    new URLSearchParams(),
    tenants.factories.one,
  );

  expect(totalCount).toBe(3);
  for (const row of data) expect(() => changelogSchema.parse(row)).not.toThrow();
  // Newest first: the void on entry 5, then the corrections on entry 1 and entry 3.
  expect(data.map((row) => [row.entry_id, row.action])).toEqual([
    [5, "void"],
    [1, "plate_correction"],
    [3, "plate_correction"],
  ]);
  const correction = data[1];
  expect(correction).toMatchObject({
    factory_id: tenants.factories.one,
    center_id: tenants.centers.oneA,
    center_name: "Center One A",
    actor_id: "manager-1",
    actor_name: "User manager-1",
    actor_username: "manager-1",
    actor_role: "manager",
    vehicle_number: "KA01CD5678",
    old_vehicle_number: "MH12AB0000",
    new_vehicle_number: "KA01CD5678",
  });
  expect(correction?.entry).toMatchObject({
    id: 1,
    factory_id: tenants.factories.one,
    plate_edited: true,
    is_linked: true,
    weighment_id: 1,
    weighment: { id: 1, in_entry_id: 1, out_entry_id: 2, plate_edited: true },
  });
  expect(correction?.entry.changelogs.map((log) => log.actor_username)).toEqual(["manager-1"]);
});

test("manual rows match the changelog schema and carry the entry's creator and weighment", async () => {
  const { db, tenants } = open();
  const { data, totalCount } = await runList(
    db,
    manualChangelogsSource,
    new URLSearchParams(),
    tenants.factories.one,
  );

  expect(totalCount).toBe(2);
  for (const row of data) expect(() => changelogSchema.parse(row)).not.toThrow();
  expect(ids(data)).toEqual([2, 1]);
  const correction = data[1];
  expect(correction).toMatchObject({
    action: "plate_correction",
    actor_name: "User manager-1",
    center_name: "Center One A",
    vehicle_number: "MH12AB1234",
  });
  expect(correction?.entry).toMatchObject({
    id: 1,
    creator_id: "operator-1",
    creator_username: "operator-1",
    creator_role: "operator",
    weighment: {
      id: 1,
      type: "inbound",
      net: 600,
      in_creator_id: "operator-1",
      out_creator_id: "operator-1",
    },
  });
  expect(data[0]?.entry).toMatchObject({ id: 3, type: "in", weighment: null, is_linked: false });
});

test("search matches the actor's name or username, the center name, plates and reasons", async () => {
  const { db, tenants } = open();
  const search = async (source: typeof automaticChangelogsSource, term: string) =>
    ids(
      (
        await runList(db, source, new URLSearchParams({ search: term }), tenants.factories.one, {
          all: true,
        })
      ).data,
    );

  // admin-1 wrote only the void on entry 3 (manual) and the automatic ones at ids 1 and 3.
  expect(await search(automaticChangelogsSource, "admin-1")).toEqual([3, 1]);
  expect(await search(automaticChangelogsSource, "USER MANAGER")).toEqual([2]);
  expect(await search(automaticChangelogsSource, "center one a")).toEqual([3, 2, 1]);
  expect(await search(automaticChangelogsSource, "center one b")).toEqual([]);
  expect(await search(automaticChangelogsSource, "MH12AB0000")).toEqual([2, 1]);
  expect(await search(automaticChangelogsSource, "bad reading")).toEqual([3]);
  expect(await search(manualChangelogsSource, "admin-1")).toEqual([2]);
  expect(await search(manualChangelogsSource, "manager-1")).toEqual([1]);
  expect(await search(manualChangelogsSource, "duplicate")).toEqual([2]);
});

test("facets by action, entry type, entry and actor narrow the list", async () => {
  const { db, tenants } = open();
  const list = async (query: string) =>
    ids(
      (
        await runList(
          db,
          automaticChangelogsSource,
          new URLSearchParams(query),
          tenants.factories.one,
          { all: true },
        )
      ).data,
    );

  expect(await list("action=void")).toEqual([3]);
  expect(await list("actor_id=admin-1")).toEqual([3, 1]);
  expect(await list("entry_id=1,3")).toEqual([2, 1]);
  expect(await list("center_id=999")).toEqual([]);
});

test("every query stays inside the session factory, whatever the search or facets name", async () => {
  const { db, sqlite, tenants } = open();
  const cases = [
    [automaticChangelogsSource, tenants.factories.one, 3],
    [automaticChangelogsSource, tenants.factories.two, 1],
    [manualChangelogsSource, tenants.factories.one, 2],
    [manualChangelogsSource, tenants.factories.two, 1],
  ] as const;
  for (const [source, factoryId, expected] of cases) {
    const otherCenter =
      factoryId === tenants.factories.one ? tenants.centers.two : tenants.centers.oneA;
    for (const query of [
      "",
      "search=other",
      "search=admin-2",
      "search=center",
      "actor_id=admin-1,admin-2",
      `center_id=${otherCenter}`,
      "entry_id=1,3,5,13",
    ]) {
      const { data, totalCount } = await runList(db, source, new URLSearchParams(query), factoryId);
      expect(
        data.every((row) => row.factory_id === factoryId),
        query,
      ).toBe(true);
      expect(totalCount, query).toBeLessThanOrEqual(expected);
      expect(data.length).toBe(totalCount);
    }
    const { totalCount } = await runList(db, source, new URLSearchParams(), factoryId);
    expect(totalCount).toBe(expected);
  }
  // The other factory's rows exist, so the scope (not an empty table) is what held.
  expect(sqlite.prepare("SELECT count(*) AS n FROM automatic_changelogs").get()).toEqual({ n: 4 });
  expect(sqlite.prepare("SELECT count(*) AS n FROM manual_changelogs").get()).toEqual({ n: 3 });
});

test("a 100-character search runs on both sources", async () => {
  const { db, tenants } = open();
  for (const source of [automaticChangelogsSource, manualChangelogsSource]) {
    await expect(
      runList(db, source, new URLSearchParams({ search: "x".repeat(100) }), tenants.factories.one),
    ).resolves.toMatchObject({ totalCount: 0 });
  }
});

test.each([
  ["automatic", "read_changelogs_automatic", 3, 1],
  ["manual", "read_changelogs_manual", 2, 1],
] as const)(
  "GET /api/changelogs/%s lists the session factory's rows under %s",
  async (mode, limiter, factoryOneCount, factoryTwoCount) => {
    const GET = routes[mode];
    const { db, tenants } = open();
    route.db = db;
    const call = async (factoryId: number, query = "") => {
      route.user = { id: "admin-1", name: "A", username: "a", role: "operator", factoryId };
      route.hits = [];
      const result = await GET({
        req: { url: `http://localhost/api/changelogs/${mode}${query}` },
      } as never);
      return result instanceof Response ? result : Response.json(result);
    };

    const one = await call(tenants.factories.one);
    expect(one.status).toBe(200);
    expect(await one.json()).toMatchObject({
      totalCount: factoryOneCount,
      page: 1,
      pageSize: 15,
      totalPages: 1,
    });
    expect(route.hits).toEqual([`${limiter}:admin-1`]);

    const two = (await (await call(tenants.factories.two)).json()) as {
      data: { factory_id: number }[];
    };
    expect(two.data).toHaveLength(factoryTwoCount);
    expect(two.data.every((row) => row.factory_id === tenants.factories.two)).toBe(true);

    const everything = (await (
      await call(tenants.factories.one, "?all=true&pageSize=1")
    ).json()) as {
      data: unknown[];
    };
    expect(everything.data).toHaveLength(factoryOneCount);

    route.user = null;
    expect(
      ((await GET({ req: { url: "http://localhost/api/changelogs" } } as never)) as Response)
        .status,
    ).toBe(401);
  },
);
