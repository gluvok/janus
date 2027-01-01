import { beforeEach, expect, test, vi } from "vitest";
import { sha256Hex } from "../lib/auth/hash.ts";
import { supabase } from "../lib/supabase.ts";
import { ADMIN_PASSWORD, adminPanelRequest } from "./helpers/requests.ts";

vi.mock("@/lib/supabase", () => ({ supabase: { rpc: vi.fn(), from: vi.fn() } }));
vi.mock("argon2", () => ({ default: { hash: async (password: string) => `argon2:${password}` } }));

const { POST } = await import("../app/api/admin/factories/route.ts");

const create = (body: unknown) => POST(adminPanelRequest("POST", "factories", body));

beforeEach(() => {
  vi.stubEnv("ADMIN_PANEL_PASSWORD", ADMIN_PASSWORD);
});

test("the factory, its admin and its centers are created in one database call", async () => {
  vi.mocked(supabase.rpc).mockResolvedValueOnce({
    data: { id: 9, name: "Acme" },
    error: null,
  } as never);

  const res = await create({ name: "Acme", centers: 2 });

  expect(res.status).toBe(201);
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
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
    p_email: null,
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

test("an optional email is normalized and passed to create_factory", async () => {
  vi.mocked(supabase.rpc).mockResolvedValueOnce({
    data: { id: 10, name: "Beta" },
    error: null,
  } as never);

  const res = await create({ name: "Beta", email: "  Alerts@Beta.COM ", centers: 1 });

  expect(res.status).toBe(201);
  expect(supabase.rpc).toHaveBeenCalledWith(
    "create_factory",
    expect.objectContaining({ p_name: "Beta", p_email: "alerts@beta.com" }),
  );
});

test("a taken factory email is a 409", async () => {
  vi.mocked(supabase.rpc).mockResolvedValueOnce({
    data: null,
    error: {
      code: "23505",
      message: 'duplicate key value violates unique constraint "idx_factories_email_unique"',
    },
  } as never);

  const res = await create({ name: "Gamma", email: "taken@example.com", centers: 1 });

  expect(res.status).toBe(409);
  expect((await res.json()).error).toBe(
    "That email is already used by another factory. Enter a different email.",
  );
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
  expect((await res.json()).error).toContain("“acme_admin” is already taken");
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
