import { automaticEntries, centers } from "@schema";
import fc from "fast-check";
import { and, count, desc, eq, ne, sql } from "void/db";
import { describe, expect, test } from "vitest";

import { type ListSource, runList, SEARCH_TERM } from "@/server/list/engine";
import { automaticEntriesSource } from "@/server/list/sources/automatic-entries";

import { seedTenants } from "../server/seed-db";
import { openListDb, seedEntries } from "./drizzle-d1";

test("Drizzle .$dynamic() composes on createDb over the node:sqlite shim", async () => {
  const { sqlite, db, log } = openListDb();
  const { centers: c } = seedTenants(sqlite);
  sqlite.exec(`INSERT INTO automatic_entries (center_id, vehicle_number, weight, idempotency_key, created_at)
    VALUES (${c.oneA}, 'MH12AB1234', 500, '019b1c2a-0000-7000-8000-000000000001', '2026-12-14T10:00:00.000Z'),
           (${c.two}, 'MH12AB1234', 700, '019b1c2a-0000-7000-8000-000000000002', '2026-12-14T11:00:00.000Z')`);

  const query = db
    .select({ id: automaticEntries.id, weight: automaticEntries.weight, center: centers.name })
    .from(automaticEntries)
    .innerJoin(centers, eq(centers.id, automaticEntries.centerId))
    .$dynamic();
  const rows = await query
    .where(and(eq(centers.factoryId, 1)))
    .orderBy(desc(automaticEntries.id))
    .limit(5)
    .all();

  expect(rows).toEqual([{ id: 1, weight: 500, center: "Center One A" }]);
  expect(log).toHaveLength(1);
});

function seeded() {
  const handle = openListDb();
  const tenants = seedEntries(handle.sqlite);
  handle.log.length = 0;
  const list = (query: string, options?: { all?: boolean }) =>
    runList(
      handle.db,
      automaticEntriesSource,
      new URLSearchParams(query),
      tenants.factories.one,
      options,
    );
  return { ...handle, tenants, list };
}

const ids = (rows: { id: number }[]) => rows.map((row) => row.id);

describe("pagination", () => {
  test("default page is 15 rows of the newest entries, from 2 queries", async () => {
    const { list, log } = seeded();
    const result = await list("");
    expect(result).toMatchObject({ total_count: 12, page: 1, page_size: 15, total_pages: 1 });
    expect(result.data).toHaveLength(12);
    // Default sort created_at desc, ties broken by id desc.
    expect(ids(result.data).slice(0, 3)).toEqual([11, 7, 3]);
    expect(log).toHaveLength(2);
  });

  test("a page past the end is empty and keeps the real total", async () => {
    const { list } = seeded();
    const result = await list("page=9&page_size=5");
    expect(result).toEqual({ data: [], total_count: 12, page: 9, page_size: 5, total_pages: 3 });
    const huge = await list("page=90071992547409&page_size=100");
    expect(huge).toMatchObject({ data: [], total_count: 12, page: 90071992547409 });
  });

  test("all returns every matching row in one query", async () => {
    const { list, log } = seeded();
    const result = await list("page_size=2&type=in", { all: true });
    expect(ids(result.data).sort((a, b) => a - b)).toEqual([1, 3, 5, 7, 9, 11]);
    expect(result).toMatchObject({ total_count: 6, page: 1, page_size: 6, total_pages: 1 });
    expect(log).toHaveLength(1);
  });

  test("all with sort=none keeps the default order (created_at desc, id desc)", async () => {
    const { list } = seeded();
    const { data } = await list("sort=none", { all: true });
    expect(ids(data)).toEqual([11, 7, 3, 2, 10, 6, 5, 1, 9, 8, 4, 12]);
  });
});

describe("sorting", () => {
  test("nulls sort last in both directions", async () => {
    const { list } = seeded();
    for (const dir of ["asc", "desc"]) {
      const { data } = await list(`sort=weighment_id.${dir}`);
      const linked = data.map((row) => row.weighment_id !== null);
      expect(linked.slice(0, 4)).toEqual([true, true, true, true]);
      expect(linked.slice(4).every((value) => !value)).toBe(true);
      expect(data[0]?.weighment_id).toBe(dir === "asc" ? 1 : 2);
    }
  });

  test("inherited keys are not columns: __proto__ sort and constructor facet are ignored", async () => {
    const { list } = seeded();
    const plain = ids((await list("")).data);
    expect(ids((await list("sort=__proto__.asc")).data)).toEqual(plain);
    expect(ids((await list("constructor=1&toString=2&__proto__=3")).data)).toEqual(plain);
  });
});

describe("search and facets SQL", () => {
  test("search binds the term once as ?1 and uses instr(lower(col), lower(?1))", async () => {
    const { list, log } = seeded();
    const result = await list("search=  ka01cd  ");
    expect(ids(result.data).sort((a, b) => a - b)).toEqual([1, 4, 7, 10]);
    const [rows, count] = log;
    for (const statement of [rows, count]) {
      expect(statement?.sql).toContain(
        'instr(lower("automatic_entries"."vehicle_number"), lower(?))',
      );
      expect(statement?.sql).toContain("lower(?1)");
      expect(statement?.params[0]).toBe("ka01cd");
      expect(statement?.params.filter((p) => p === "ka01cd")).toHaveLength(1);
    }
  });

  test("relation search is a factory-scoped subquery on center names", async () => {
    const { list, log } = seeded();
    const result = await list("search=one b");
    expect(ids(result.data).sort((a, b) => a - b)).toEqual([2, 4, 6, 8, 10, 12]);
    expect(log[0]?.sql).toContain("IN (SELECT sc.id FROM centers sc");
    // "Center Two A" is factory two's: no factory one row may match through it.
    expect((await list("search=center two")).total_count).toBe(0);
  });

  test("the relation subquery binds the session factory in its own slot", async () => {
    const { db, log, tenants } = seeded();
    const factoryId = tenants.factories.two;
    await runList(db, automaticEntriesSource, new URLSearchParams("search=center"), factoryId);
    for (const { sql, params } of log) {
      const at = sql.indexOf("sc.factory_id = ?");
      expect(at).toBeGreaterThan(-1);
      const slot = sql.slice(0, at).match(/\?(?!\d)/g)?.length ?? 0;
      expect(params[slot]).toBe(factoryId);
    }
  });

  test("numbers match id, weighment id and weight; enum values by substring", async () => {
    const { list } = seeded();
    // 2: id 2, weighment 2 (entries 5, 6), and plate MH12AB1234 (entries 3, 6, 9, 12).
    expect(ids((await list("search=2")).data).sort((a, b) => a - b)).toEqual([2, 3, 5, 6, 9, 12]);
    expect(ids((await list("search=303")).data)).toEqual([3]);
    expect((await list("search=OU")).total_count).toBe(6);
  });

  test("only plain decimals reach the weight column (101 is entry 1's weight)", async () => {
    const { list } = seeded();
    expect(ids((await list("search=101")).data)).toEqual([1]);
    for (const term of ["1.01e2", "0x65", "Infinity"]) {
      expect((await list(`search=${term}`)).total_count).toBe(0);
    }
  });

  test("facet lists are bound as one JSON parameter through json_each(?)", async () => {
    const { list, log } = seeded();
    const result = await list("id=1,2,3,99&center_id=1&type=in,bogus");
    expect(ids(result.data).sort((a, b) => a - b)).toEqual([1, 3]);
    const statement = log[0];
    expect(statement?.sql.match(/json_each\(\?\)/g)).toHaveLength(3);
    expect(statement?.params).toEqual(expect.arrayContaining(["[1,2,3,99]", "[1]", '["in"]']));
  });

  test("a sent id facet with no usable id matches nothing", async () => {
    const { list } = seeded();
    expect((await list("id=abc")).total_count).toBe(0);
  });

  test("date range: a date-only to covers the whole day", async () => {
    const { list } = seeded();
    // created_at days are 2026-12-10..13; the 11th holds entries 1, 5, 9.
    const result = await list("from=2026-12-11&to=2026-12-11");
    expect(ids(result.data).sort((a, b) => a - b)).toEqual([1, 5, 9]);
  });
});

test("maximum-size input stays within 100 bound parameters", async () => {
  const { list, log } = seeded();
  const hundred = Array.from({ length: 100 }, (_, i) => i + 1).join(",");
  const query = new URLSearchParams({
    search: "9".repeat(150),
    id: hundred,
    center_id: hundred,
    type: "in,out,void",
    from: "2026-01-01",
    to: "2026-12-31T23:00:00.000Z",
    sort: Object.keys(automaticEntriesSource.sortColumns)
      .map((col) => `${col}.desc`)
      .join(","),
  });
  const result = await list(query.toString());
  expect(result.total_count).toBe(0);
  expect(log).toHaveLength(2);
  for (const statement of log) {
    const placeholders = statement.sql.match(/\?(?!\d)/g)?.length ?? 0;
    expect(statement.params).toHaveLength(placeholders);
    expect(statement.params.length).toBeLessThanOrEqual(100);
    expect(statement.params[0]).toBe("9".repeat(100));
  }
});

describe("oracle", () => {
  const SORTABLE = ["id", "vehicle_number", "weight", "type", "weighment_id", "center_id"] as const;
  type Col = (typeof SORTABLE)[number];

  test("pages equal a JS sort and slice of the seeded rows", async () => {
    const { list, sqlite } = seeded();
    const truth = sqlite
      .prepare(
        `SELECT e.id, e.vehicle_number, e.weight, e.type, e.center_id,
                (SELECT w.id FROM automatic_weighments w WHERE e.id IN (w.in_entry_id, w.out_entry_id)) AS weighment_id
         FROM automatic_entries e JOIN centers c ON c.id = e.center_id WHERE c.factory_id = 1`,
      )
      .all() as Record<Col, string | number | null>[];

    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 5 }),
        fc.integer({ min: 1, max: 7 }),
        fc.uniqueArray(fc.constantFrom(...SORTABLE), { minLength: 1, maxLength: 3 }),
        fc.array(fc.boolean(), { minLength: 3, maxLength: 3 }),
        async (page, pageSize, cols, asc) => {
          const rules = cols.map((col, i) => ({ col, ascending: asc[i] ?? true }));
          const sort = rules.map((r) => `${r.col}.${r.ascending ? "asc" : "desc"}`).join(",");
          const result = await list(`page=${page}&page_size=${pageSize}&sort=${sort}`);

          const expected = [...truth].sort((a, b) => {
            for (const { col, ascending } of rules) {
              const [x, y] = [a[col], b[col]];
              if (x === y) continue;
              if (x === null) return 1;
              if (y === null) return -1;
              return (x < y ? -1 : 1) * (ascending ? 1 : -1);
            }
            return Number(b.id) - Number(a.id);
          });
          const offset = (page - 1) * pageSize;
          expect(ids(result.data)).toEqual(
            expected.slice(offset, offset + pageSize).map((row) => row.id),
          );
          expect(result.total_count).toBe(12);
        },
      ),
      { numRuns: 60 },
    );
  });
});

describe("search term slot", () => {
  /** A source whose join binds `value` before WHERE, which would shift the term off ?1. */
  const bindsInJoin = (
    where: "rows" | "count" | "none",
    value = "outbound",
  ): ListSource<{ id: number }, { id: number }> => {
    const join = (bind: boolean) =>
      and(eq(centers.id, automaticEntries.centerId), bind ? ne(centers.name, value) : undefined);
    return {
      ...automaticEntriesSource,
      rows: (db) =>
        db
          .select({ id: automaticEntries.id })
          .from(automaticEntries)
          .innerJoin(centers, join(where === "rows"))
          .$dynamic(),
      count: (db) =>
        db
          .select({ n: count() })
          .from(automaticEntries)
          .innerJoin(centers, join(where === "count"))
          .$dynamic(),
      search: { ...automaticEntriesSource.search, integer: [], relations: [] },
      toRow: (raw) => raw,
    };
  };

  test.each([
    ["rows", false],
    ["rows", true],
    ["count", false],
    ["count", true],
  ] as const)(
    "a source that binds a value in its %s query is refused when searching (all: %s)",
    async (where, all) => {
      const { db, log } = seeded();
      const source = bindsInJoin(where);
      await expect(
        runList(db, source, new URLSearchParams("search=ka01cd"), 1, { all }),
      ).rejects.toThrow(/search term/);
      expect(log).toHaveLength(0);
      // Without a search there is no ?1, so the same source still lists.
      expect((await runList(db, source, new URLSearchParams(""), 1, { all })).total_count).toBe(12);
    },
  );

  test.each(["rows", "count"] as const)(
    "a value in the %s join that equals the search term is still refused",
    async (where) => {
      const { db, log } = seeded();
      const source = bindsInJoin(where, "ka01cd");
      await expect(runList(db, source, new URLSearchParams("search=ka01cd"), 1)).rejects.toThrow(
        /search term/,
      );
      expect(log).toHaveLength(0);
    },
  );

  test.each([false, true])(
    "a source that reads ?1 when there is no search term is refused (all: %s)",
    async (all) => {
      const { db, log } = seeded();
      const source = { ...bindsInJoin("none"), scope: () => sql`${SEARCH_TERM} IS NOT NULL` };
      await expect(runList(db, source, new URLSearchParams(""), 1, { all })).rejects.toThrow(
        /search term/,
      );
      expect(log).toHaveLength(0);
    },
  );

  test.each(["rows", "count"] as const)(
    "a source whose %s query already has a WHERE is refused",
    async (where) => {
      const { db, log } = seeded();
      const base = bindsInJoin("none");
      const source: ListSource<{ id: number }, { id: number }> = {
        ...base,
        rows: (d) =>
          where === "rows" ? base.rows(d).where(sql`${centers.factoryId} = 2`) : base.rows(d),
        count: (d) =>
          where === "count" ? base.count(d).where(sql`${centers.factoryId} = 2`) : base.count(d),
      };
      await expect(runList(db, source, new URLSearchParams(""), 1)).rejects.toThrow(/WHERE/);
      expect(log).toHaveLength(0);
    },
  );
});
