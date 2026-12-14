import { beforeEach, describe, expect, test, vi } from "vitest";
import { sha256Hex } from "../lib/auth/hash.ts";
import { supabase } from "../lib/supabase.ts";
import { centerNames, nextCenterNumber } from "../lib/schemas/onboarding.ts";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc: vi.fn(), from: vi.fn() } }));

const { POST } = await import("../app/api/quiet-harbor-gate/factories/centers/route.ts");
const { GET } = await import("../app/api/quiet-harbor-gate/factories/route.ts");

let ip = 0;
const request = (method: string, path: string, body?: unknown, password = "correct horse") =>
  new Request(`http://mesto.example/api/quiet-harbor-gate/${path}`, {
    method,
    headers: {
      host: "mesto.example",
      origin: "http://mesto.example",
      "content-type": "application/json",
      "x-admin-password": password,
      // Each request comes from its own address, so the admin limiter never trips.
      "x-forwarded-for": `198.51.100.${++ip}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const add = (body: unknown, password?: string) =>
  POST(request("POST", "factories/centers", body, password));

type DbError = { code: string; message: string } | null;

/** Stubs the three queries the add-centers route makes, and records what it inserts. */
function mockDb({
  factory = { id: 9, name: "Acme" } as { id: number; name: string } | null,
  existing = [] as string[],
  insertError = null as DbError,
} = {}) {
  const inserted: Array<{ factory_id: number; name: string; api_key_hash: string }>[] = [];
  vi.mocked(supabase.from).mockImplementation(((table: string) => {
    if (table === "factories") {
      return {
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: factory, error: null }) }),
        }),
      };
    }
    return {
      select: () => ({
        eq: async () => ({ data: existing.map((name) => ({ name })), error: null }),
      }),
      insert: async (rows: (typeof inserted)[number]) => {
        inserted.push(rows);
        return { error: insertError };
      },
    };
  }) as never);
  return inserted;
}

beforeEach(() => {
  vi.stubEnv("ADMIN_PANEL_PASSWORD", "correct horse");
});

describe("nextCenterNumber", () => {
  test("starts at 1 when no center is numbered", () => {
    expect(nextCenterNumber("Acme", [])).toBe(1);
    expect(nextCenterNumber("Acme", ["Main gate", "North yard"])).toBe(1);
  });

  test("continues after the highest number, in either name form", () => {
    expect(nextCenterNumber("Acme", ["Center 1 of Acme", "Center 3 of Acme"])).toBe(4);
    expect(nextCenterNumber("Acme", ["Center 2 of Acme", "Center 7"])).toBe(8);
  });

  test("ignores centers named after another factory and huge renamed numbers", () => {
    expect(
      nextCenterNumber("Acme", [
        "Center 2 of Acme",
        "Center 9 of Acme Old",
        "Center 9007199254740993 of Acme",
      ]),
    ).toBe(3);
  });

  test("treats regex characters in the factory name literally", () => {
    expect(nextCenterNumber("A.B (Pvt)", ["Center 4 of A.B (Pvt)", "Center 8 of AxB (Pvt)"])).toBe(
      5,
    );
    expect(nextCenterNumber("C++ Mills", ["Center 2 of C++ Mills"])).toBe(3);
  });
});

describe("centerNames", () => {
  test("numbers from the given start", () => {
    expect(centerNames("Acme", 2, 4)).toEqual(["Center 4 of Acme", "Center 5 of Acme"]);
  });

  test("drops the factory name when the full name would pass 50 characters", () => {
    const longName = "A".repeat(40);
    expect(centerNames(longName, 1, 1)).toEqual(["Center 1"]);
  });
});

describe("POST /api/quiet-harbor-gate/factories/centers", () => {
  test("adds centers numbered after the existing ones, storing only key hashes", async () => {
    const inserted = mockDb({ existing: ["Center 1 of Acme", "Center 2 of Acme", "Main gate"] });

    const res = await add({ factory_id: 9, centers: 2 });

    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data.factory).toEqual({ id: 9, name: "Acme" });
    expect(data.centers.map((c: { name: string }) => c.name)).toEqual([
      "Center 3 of Acme",
      "Center 4 of Acme",
    ]);
    expect(inserted).toEqual([
      data.centers.map((c: { name: string; api_key: string }) => ({
        factory_id: 9,
        name: c.name,
        api_key_hash: sha256Hex(c.api_key),
      })),
    ]);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  test("an unknown factory is a 404 and inserts nothing", async () => {
    const inserted = mockDb({ factory: null });

    const res = await add({ factory_id: 404, centers: 1 });

    expect(res.status).toBe(404);
    expect(inserted).toEqual([]);
  });

  test("a clash on a center name is a 409", async () => {
    mockDb({
      insertError: {
        code: "23505",
        message: 'duplicate key value violates unique constraint "uq_centers_factory_name"',
      },
    });

    const res = await add({ factory_id: 9, centers: 1 });

    expect(res.status).toBe(409);
  });

  test("any other database error is a 500 without its detail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockDb({
      insertError: {
        code: "23505",
        message: 'duplicate key value violates unique constraint "centers_api_key_hash_key"',
      },
    });

    const res = await add({ factory_id: 9, centers: 1 });

    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("centers_api_key_hash_key");
  });

  test("an invalid body is a 400", async () => {
    mockDb();
    expect((await add({ factory_id: 9, centers: 0 })).status).toBe(400);
    expect((await add({ factory_id: 9, centers: 2, extra: true })).status).toBe(400);
  });

  test("a wrong password is a 403", async () => {
    const inserted = mockDb();

    const res = await add({ factory_id: 9, centers: 1 }, "wrong");

    expect(res.status).toBe(403);
    expect(inserted).toEqual([]);
  });
});

describe("GET /api/quiet-harbor-gate/factories", () => {
  test("lists every factory with its center count", async () => {
    vi.mocked(supabase.from).mockImplementation((() => ({
      select: () => ({
        order: async () => ({
          data: [
            { id: 2, name: "Acme", centers: [{ count: 3 }] },
            { id: 1, name: "Beta", centers: [{ count: 0 }] },
          ],
          error: null,
        }),
      }),
    })) as never);

    const res = await GET(request("GET", "factories"));

    expect(res.status).toBe(200);
    expect((await res.json()).data).toEqual([
      { id: 2, name: "Acme", center_count: 3 },
      { id: 1, name: "Beta", center_count: 0 },
    ]);
  });
});
