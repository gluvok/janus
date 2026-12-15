import { beforeEach, expect, test, vi } from "vitest";
import { sha256Hex } from "../lib/auth/hash.ts";
import { supabase } from "../lib/supabase.ts";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc: vi.fn(), from: vi.fn() } }));
vi.mock("argon2", () => ({ default: { hash: async (password: string) => `argon2:${password}` } }));

const { POST } = await import("../app/api/quiet-harbor-gate/factories/route.ts");

let ip = 0;
const create = (body: unknown) =>
  POST(
    new Request("http://mesto.example/api/quiet-harbor-gate/factories", {
      method: "POST",
      headers: {
        host: "mesto.example",
        origin: "http://mesto.example",
        "content-type": "application/json",
        "x-admin-password": "correct horse",
        // Each request comes from its own address, so the admin limiter never trips.
        "x-forwarded-for": `198.51.100.${++ip}`,
      },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  vi.stubEnv("ADMIN_PANEL_PASSWORD", "correct horse");
});

test("the factory, its admin and its centers are created in one database call", async () => {
  vi.mocked(supabase.rpc).mockResolvedValueOnce({
    data: { id: 9, name: "Acme" },
    error: null,
  } as never);

  const res = await create({ name: "Acme", centers: 2 });

  expect(res.status).toBe(201);
  const { data } = await res.json();
  expect(data.factory).toEqual({ id: 9, name: "Acme" });
  expect(data.admin.username).toBe("acme_admin");
  expect(data.centers.map((c: { name: string }) => c.name)).toEqual([
    "Center 1 of Acme",
    "Center 2 of Acme",
  ]);
  expect(supabase.from).not.toHaveBeenCalled();

  // Only hashes reach the database; the raw keys and password are in the response alone.
  const [fn, args] = vi.mocked(supabase.rpc).mock.calls[0] as [string, Record<string, unknown>];
  expect(fn).toBe("create_factory");
  expect(args).toMatchObject({
    p_name: "Acme",
    p_admin_username: "acme_admin",
    p_admin_name: "Admin Acme",
    p_admin_password_hash: `argon2:${data.admin.password}`,
    p_centers: data.centers.map((c: { name: string; api_key: string }) => ({
      name: c.name,
      api_key_hash: sha256Hex(c.api_key),
    })),
  });
  // The factory's own key is returned once too, so its systems can call /api/v1.
  expect(args.p_api_key_hash).toBe(sha256Hex(data.api_key));
});

test("a taken admin username is a 409", async () => {
  vi.mocked(supabase.rpc).mockResolvedValueOnce({
    data: null,
    error: {
      code: "23505",
      message: 'duplicate key value violates unique constraint "users_username_key"',
    },
  } as never);

  const res = await create({ name: "Acme", centers: 1 });

  expect(res.status).toBe(409);
  expect((await res.json()).error).toContain('"acme_admin" is already taken');
});

test("any other database error is a 500 without its detail", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(supabase.rpc).mockResolvedValueOnce({
    data: null,
    error: {
      code: "23505",
      message: 'duplicate key value violates unique constraint "centers_api_key_hash_key"',
    },
  } as never);

  const res = await create({ name: "Acme", centers: 1 });

  expect(res.status).toBe(500);
  expect(JSON.stringify(await res.json())).not.toContain("centers_api_key_hash_key");
});
