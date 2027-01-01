import { beforeEach, describe, expect, test, vi } from "vitest";
import { sha256Hex } from "../lib/auth/hash.ts";
import { supabase } from "../lib/supabase.ts";
import { ADMIN_PASSWORD, adminPanelRequest } from "./helpers/requests.ts";

vi.mock("@/lib/supabase", () => ({ supabase: { rpc: vi.fn(), from: vi.fn() } }));

const { POST } = await import("../app/api/admin/factories/centers/route.ts");
const { GET } = await import("../app/api/admin/factories/route.ts");

const KEY = "4c1f6f0e-3f0a-4c52-9a57-0d2f6c1b8e11";
const EARLIER_KEY = "0b0f3a52-6f55-4a7c-8f0e-9f1f0f1d2c3b";

const add = (body: object, password?: string) =>
  POST(adminPanelRequest("POST", "factories/centers", { idempotency_key: KEY, ...body }, password));

type DbError = { code: string; message: string } | null;

/** Stubs the three queries the add-centers route makes, and records what it inserts. */
function mockDb({
  factory = { id: 9, name: "Acme" } as { id: number; name: string } | null,
  existing = [] as string[],
  sentEarlier = [] as string[],
  insertError = null as DbError,
} = {}) {
  const inserted: Array<{
    factory_id: number;
    name: string;
    api_key_hash: string;
    idempotency_key: string;
  }>[] = [];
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
        eq: () => ({
          order: async () => ({
            data: [
              ...existing.map((name) => ({ name, idempotency_key: null })),
              ...sentEarlier.map((name) => ({ name, idempotency_key: EARLIER_KEY })),
            ],
            error: null,
          }),
        }),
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
  vi.stubEnv("ADMIN_PANEL_PASSWORD", ADMIN_PASSWORD);
});

describe("POST /api/admin/factories/centers", () => {
  test("adds centers numbered after the existing ones, storing only key hashes", async () => {
    const inserted = mockDb({ existing: ["Center 1 of Acme", "Center 2 of Acme", "Main gate"] });

    const res = await add({ factory_id: 9, centers: 2 });

    expect(res.status).toBe(201);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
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
        idempotency_key: KEY,
      })),
    ]);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  test("a renamed factory's new centers continue the old numbering", async () => {
    mockDb({ existing: ["Center 1 of Old Mills", "Center 2 of Old Mills"] });

    const res = await add({ factory_id: 9, centers: 1 });

    const { data } = await res.json();
    expect(data.centers.map((c: { name: string }) => c.name)).toEqual(["Center 3 of Acme"]);
  });

  test("the same form sent again adds nothing, even for another number of centers", async () => {
    const inserted = mockDb({
      existing: ["Center 1 of Acme"],
      sentEarlier: ["Center 2 of Acme", "Center 3 of Acme", "Center 4 of Acme"],
    });

    const res = await add({ factory_id: 9, centers: 5, idempotency_key: EARLIER_KEY });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: null,
      message:
        "An earlier attempt already added “Center 2 of Acme” to “Center 4 of Acme”. An admin can make their device keys on the Centers page.",
    });
    expect(inserted).toEqual([]);
  });

  test("a repeat for one center names it", async () => {
    mockDb({ sentEarlier: ["Center 1 of Acme"] });

    const res = await add({ factory_id: 9, centers: 1, idempotency_key: EARLIER_KEY });

    expect((await res.json()).message).toBe(
      "An earlier attempt already added “Center 1 of Acme”. An admin can make its device key on the Centers page.",
    );
  });

  test("a new form adds centers after another form's", async () => {
    const inserted = mockDb({ sentEarlier: ["Center 1 of Acme"] });

    expect((await add({ factory_id: 9, centers: 1 })).status).toBe(201);
    expect(inserted[0].map(({ name }) => name)).toEqual(["Center 2 of Acme"]);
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
    expect((await add({ factory_id: 9, centers: 2, idempotency_key: null })).status).toBe(400);
    expect((await add({ factory_id: 9, centers: 2, idempotency_key: "again" })).status).toBe(400);
  });

  test("a wrong password is a 403", async () => {
    const inserted = mockDb();

    const res = await add({ factory_id: 9, centers: 1 }, "wrong");

    expect(res.status).toBe(403);
    expect(inserted).toEqual([]);
  });
});

describe("GET /api/admin/factories", () => {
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

    const res = await GET(adminPanelRequest("GET", "factories"));

    expect(res.status).toBe(200);
    expect((await res.json()).data).toEqual([
      { id: 2, name: "Acme", center_count: 3 },
      { id: 1, name: "Beta", center_count: 0 },
    ]);
  });
});
