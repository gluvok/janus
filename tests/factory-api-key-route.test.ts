import { beforeEach, expect, test, vi } from "vitest";
import { getAuthSession } from "../lib/auth/index.ts";
import { sha256Hex } from "../lib/auth/hash.ts";
import { supabase } from "../lib/supabase.ts";
import type { UserRole } from "../lib/schemas/users.ts";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn() } }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/auth/index.ts")>()),
  getAuthSession: vi.fn(),
}));

const { POST } = await import("../app/api/factories/api-key/route.ts");

const factory = {
  id: 7,
  name: "Acme",
  receipt_images_per_row: 2,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-18T00:00:00Z",
};

let userId = 0;
function signInAs(role: UserRole) {
  // A user of its own per test, so the regenerate limiter never trips across tests.
  vi.mocked(getAuthSession).mockResolvedValue({
    user: { id: ++userId, role } as never,
    factory: factory as never,
  });
}

const regenerate = () =>
  POST(
    new Request("http://mesto.example/api/factories/api-key", {
      method: "POST",
      headers: { host: "mesto.example", origin: "http://mesto.example" },
    }),
  );

let update: ReturnType<typeof vi.fn>;
let eq: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.mocked(supabase.from).mockReset();
  eq = vi.fn(() => ({
    select: () => ({ single: async () => ({ data: factory, error: null }) }),
  }));
  update = vi.fn(() => ({ eq }));
  vi.mocked(supabase.from).mockReturnValue({ update } as never);
});

test("an admin gets a new key once; only its digest is stored, on their own factory", async () => {
  signInAs("admin");

  const res = await regenerate();
  const body = await res.json();

  expect(res.status).toBe(200);
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  expect(body.data.api_key).toMatch(/^[a-f0-9]{64}$/);
  expect(body.data.factory).toEqual(factory);
  expect(supabase.from).toHaveBeenCalledWith("factories");
  expect(update).toHaveBeenCalledWith({ api_key_hash: sha256Hex(body.data.api_key) });
  expect(eq).toHaveBeenCalledWith("id", factory.id);
});

test("every regeneration makes a different key", async () => {
  signInAs("admin");
  const first = await (await regenerate()).json();
  const second = await (await regenerate()).json();

  expect(first.data.api_key).not.toBe(second.data.api_key);
});

test.each(["manager", "operator"] as const)("a %s can't regenerate the key", async (role) => {
  signInAs(role);

  const res = await regenerate();

  expect(res.status).toBe(403);
  expect(supabase.from).not.toHaveBeenCalled();
});

test("a failed update is a 500 that leaks nothing", async () => {
  signInAs("admin");
  eq.mockReturnValueOnce({
    select: () => ({ single: async () => ({ data: null, error: { message: "db down" } }) }),
  });

  const res = await regenerate();
  const text = await res.text();

  expect(res.status).toBe(500);
  expect(text).not.toContain("db down");
  expect(text).not.toMatch(/[a-f0-9]{64}/);
});

test("the limit is three regenerations per admin", async () => {
  signInAs("admin");
  for (let i = 0; i < 3; i++) expect((await regenerate()).status).toBe(200);

  expect((await regenerate()).status).toBe(429);
});
