import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { sha256Hex } from "../lib/auth/hash.ts";
import { supabase } from "../lib/supabase.ts";
import { createDatabase, createFactory, type TestFactory } from "./helpers/database.ts";
import { ADMIN_PASSWORD, adminPanelRequest } from "./helpers/requests.ts";

vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock("argon2", () => ({ default: { hash: async (password: string) => `argon2:${password}` } }));

const { GET } = await import("../app/api/admin/factories/admins/route.ts");
const resetPassword = (await import("../app/api/admin/factories/admins/password/route.ts")).POST;
const demote = (await import("../app/api/admin/factories/admins/demote/route.ts")).POST;
const issueKey = (await import("../app/api/admin/factories/api-key/route.ts")).POST;

const post = (route: typeof demote, body: unknown, password?: string) =>
  route(adminPanelRequest("POST", "factories", body, password));

const ADMINS = [
  { id: 1, username: "asha", name: "Asha" },
  { id: 2, username: "ravi", name: "Ravi" },
];

type Answer = { data: unknown; error: unknown };
/** Each query in turn: the table, what it wrote and its filters. */
let queries: { table: string; update?: Record<string, string>; filters: Record<string, unknown> }[];

/** Answers the route's queries one after another. */
function mockDb(...answers: Answer[]) {
  queries = [];
  vi.mocked(supabase.from).mockImplementation(((table: string) => {
    const answer = answers[queries.length];
    const query: (typeof queries)[number] = { table, filters: {} };
    queries.push(query);
    // A real promise, so the query can be awaited at any point in the chain.
    const chain = Object.assign(Promise.resolve(answer), {
      select: () => chain,
      order: () => chain,
      update: (values: Record<string, string>) => {
        query.update = values;
        return chain;
      },
      eq: (column: string, value: unknown) => {
        query.filters[column] = value;
        return chain;
      },
      maybeSingle: async () => answer,
    });
    return chain;
  }) as never);
}

const ok = (data: unknown): Answer => ({ data, error: null });
const failed: Answer = { data: null, error: { message: "db down" } };

beforeEach(() => {
  vi.stubEnv("ADMIN_PANEL_PASSWORD", ADMIN_PASSWORD);
  mockDb();
});

describe("GET /api/admin/factories/admins", () => {
  test("lists the admins of the one factory asked for", async () => {
    mockDb(ok(ADMINS));

    const res = await GET(adminPanelRequest("GET", "factories/admins?factory_id=9"));

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect((await res.json()).data).toEqual(ADMINS);
    expect(queries).toEqual([{ table: "users", filters: { factory_id: 9, role: "admin" } }]);
  });

  test("a missing or malformed factory is a 400", async () => {
    for (const query of ["", "?factory_id=x", "?factory_id=0"]) {
      const res = await GET(adminPanelRequest("GET", `factories/admins${query}`));
      expect(res.status).toBe(400);
    }
    expect(queries).toEqual([]);
  });
});

describe("POST /api/admin/factories/admins/password", () => {
  test("sets a random password, shown once, on that factory's admin only", async () => {
    mockDb(ok({ username: "asha" }));

    const res = await post(resetPassword, { factory_id: 9, user_id: 1 });
    const { data } = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(data.username).toBe("asha");
    expect(data.password).toMatch(/^[\w-]{16}$/);
    expect(queries).toEqual([
      {
        table: "users",
        update: { password_hash: `argon2:${data.password}` },
        filters: { id: 1, factory_id: 9, role: "admin" },
      },
    ]);
  });

  test("someone who is not an admin of that factory is a 404", async () => {
    mockDb(ok(null));
    expect((await post(resetPassword, { factory_id: 9, user_id: 5 })).status).toBe(404);
  });
});

describe("POST /api/admin/factories/api-key", () => {
  test("issues a new factory key, storing only its digest", async () => {
    mockDb(ok({ name: "Acme" }));

    const res = await post(issueKey, { factory_id: 9 });
    const { data } = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(data.api_key).toMatch(/^[a-f0-9]{64}$/);
    expect(queries).toEqual([
      {
        table: "factories",
        update: { api_key_hash: sha256Hex(data.api_key) },
        filters: { id: 9 },
      },
    ]);
  });

  test("an unknown factory is a 404", async () => {
    mockDb(ok(null));
    expect((await post(issueKey, { factory_id: 404 })).status).toBe(404);
  });
});

test.each([
  ["password", resetPassword],
  ["demote", demote],
  ["api-key", issueKey],
])("%s: a wrong panel password, a bad body and a database error leak nothing", async (_, route) => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const body = { factory_id: 9, ...(route === issueKey ? {} : { user_id: 1 }) };
  expect((await post(route, body, "wrong")).status).toBe(403);
  expect((await post(route, { ...body, extra: true })).status).toBe(400);
  expect(queries).toEqual([]);

  mockDb(failed);
  vi.mocked(supabase.rpc).mockResolvedValue(failed as never);
  const res = await post(route, body);
  expect(res.status).toBe(500);
  expect(await res.text()).not.toMatch(/db down|[a-f0-9]{64}|argon2/);
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/[a-f0-9]{64}|argon2/);
});

describe("in the real schema", () => {
  let db: PGlite;
  let factory: TestFactory;
  beforeAll(async () => {
    db = await createDatabase();
    factory = await createFactory(db, "Acme");
  }, 60_000);
  afterAll(() => db.close());

  test.each([
    ["a new password", "password_hash = '$argon2id$v=19$m=65536,t=3,p=4$new$hash'"],
    ["a demotion", "role = 'operator'"],
  ])("%s signs the admin out everywhere", async (_, change) => {
    await db.query(
      "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 day')",
      [sha256Hex(change), factory.adminId],
    );

    const { affectedRows } = await db.query(
      `UPDATE users SET ${change} WHERE id = $1 AND factory_id = $2 AND role = 'admin'`,
      [factory.adminId, factory.id],
    );

    expect(affectedRows).toBe(1);
    const { rows } = await db.query("SELECT 1 FROM sessions WHERE user_id = $1", [factory.adminId]);
    expect(rows).toEqual([]);
  });

  describe("POST /api/admin/factories/admins/demote", () => {
    /** A factory of its own with two admins. */
    async function createTwoAdmins(name: string) {
      const { id, adminId } = await createFactory(db, name);
      const { rows } = await db.query<{ id: number }>(
        `INSERT INTO users (factory_id, username, name, role, password_hash)
         VALUES ($1, $2, 'Second Admin', 'admin', 'hash') RETURNING id`,
        [id, `${name.toLowerCase()}_second`],
      );
      return { id, adminIds: [adminId, rows[0].id] };
    }

    const rolesOf = async (factoryId: number) =>
      (
        await db.query<{ role: string }>(
          "SELECT role FROM users WHERE factory_id = $1 ORDER BY id",
          [factoryId],
        )
      ).rows.map((row) => row.role);

    const demoteAdmin = (factoryId: number, userId: number) =>
      post(demote, { factory_id: factoryId, user_id: userId });

    beforeEach(() => {
      vi.mocked(supabase.rpc).mockImplementation((async (
        name: string,
        args: Record<string, unknown>,
      ) => {
        const params = Object.keys(args).map((arg, i) => `${arg} => $${i + 1}`);
        try {
          const { rows } = await db.query<{ result: unknown }>(
            `SELECT ${name}(${params.join(", ")}) AS result`,
            Object.values(args),
          );
          return { data: rows[0].result, error: null };
        } catch (error) {
          return { data: null, error };
        }
      }) as never);
    });

    test("makes one of several admins an operator", async () => {
      const { id, adminIds } = await createTwoAdmins("Several");

      const res = await demoteAdmin(id, adminIds[1]);

      expect(res.status).toBe(200);
      expect(res.headers.get("Cache-Control")).toBe("private, no-store");
      expect(await res.json()).toEqual({
        data: { id: adminIds[1] },
        message: "“several_second” is now an operator and is signed out everywhere.",
      });
      expect(await rolesOf(id)).toEqual(["admin", "operator"]);
    });

    test("two demotions at once leave the factory an admin", async () => {
      const { id, adminIds } = await createTwoAdmins("Parallel");

      const responses = await Promise.all(adminIds.map((adminId) => demoteAdmin(id, adminId)));

      expect(responses.map((res) => res.status).sort()).toEqual([200, 409]);
      expect((await rolesOf(id)).sort()).toEqual(["admin", "operator"]);
    });

    test("someone who is not an admin of that factory is a 404 and stays as they are", async () => {
      const { id, adminIds } = await createTwoAdmins("Mine");
      const other = await createTwoAdmins("Theirs");
      await demoteAdmin(id, adminIds[1]);

      expect((await demoteAdmin(id, adminIds[1])).status).toBe(404);
      expect((await demoteAdmin(id, other.adminIds[0])).status).toBe(404);
      expect(await rolesOf(other.id)).toEqual(["admin", "admin"]);
    });
  });
});
