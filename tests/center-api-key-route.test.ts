import { beforeEach, expect, test, vi } from "vitest";
import { getAuthSession } from "../lib/auth/index.ts";
import { sha256Hex } from "../lib/auth/hash.ts";
import { supabase } from "../lib/supabase.ts";
import type { UserRole } from "../lib/schemas/users.ts";
import { sameOriginRequest } from "./helpers/requests.ts";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn() } }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/auth/index.ts")>()),
  getAuthSession: vi.fn(),
}));

const { POST } = await import("../app/api/centers/api-key/route.ts");

let userId = 0;
function signInAs(role: UserRole) {
  // A user of its own per test, so the limiter never trips across tests.
  vi.mocked(getAuthSession).mockResolvedValue({
    user: { ...sampleUser, id: ++userId, role },
    factory: sampleFactory,
  });
}

const regenerate = (body: unknown = { id: 4 }) =>
  POST(sameOriginRequest("/api/centers/api-key", { body }));

let result: { data: unknown; error: unknown };
const eq = vi.fn();
const update = vi.fn();
beforeEach(() => {
  result = { data: { id: 4 }, error: null };
  const query = { eq, select: () => ({ maybeSingle: async () => result }) };
  eq.mockReset().mockReturnValue(query);
  update.mockReset().mockReturnValue(query);
  vi.mocked(supabase.from)
    .mockReset()
    .mockReturnValue({ update } as never);
});

test("an admin gets a center's new key once; only its digest is stored, in their own factory", async () => {
  signInAs("admin");

  const res = await regenerate();
  const { data } = await res.json();

  expect(res.status).toBe(200);
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  expect(data.api_key).toMatch(/^[a-f0-9]{64}$/);
  expect(supabase.from).toHaveBeenCalledWith("centers");
  expect(update).toHaveBeenCalledWith({ api_key_hash: sha256Hex(data.api_key) });
  expect(eq.mock.calls).toEqual([
    ["id", 4],
    ["factory_id", sampleFactory.id],
  ]);
});

test("a center of another factory is a 404 with no key", async () => {
  signInAs("admin");
  result = { data: null, error: null };

  const res = await regenerate();

  expect(res.status).toBe(404);
  expect(await res.text()).not.toMatch(/[a-f0-9]{64}/);
});

test.each(["manager", "operator"] as const)("a %s can't regenerate a key", async (role) => {
  signInAs(role);
  expect((await regenerate()).status).toBe(403);
  expect(supabase.from).not.toHaveBeenCalled();
});

test("a body without a valid center is a 400", async () => {
  signInAs("admin");
  expect((await regenerate({})).status).toBe(400);
  expect((await regenerate({ id: 4, factory_id: 2 })).status).toBe(400);
  expect(supabase.from).not.toHaveBeenCalled();
});

test("a failed update is a 500 that leaks nothing", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  signInAs("admin");
  result = { data: null, error: { message: "db down" } };

  const res = await regenerate();
  const text = await res.text();

  expect(res.status).toBe(500);
  expect(text).not.toContain("db down");
  expect(text).not.toMatch(/[a-f0-9]{64}/);
});

test("the limit is ten regenerations per admin", async () => {
  signInAs("admin");
  for (let i = 0; i < 10; i++) expect((await regenerate()).status).toBe(200);

  expect((await regenerate()).status).toBe(429);
});
