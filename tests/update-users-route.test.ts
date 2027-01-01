import argon2 from "argon2";
import { beforeEach, expect, test, vi } from "vitest";
import { getAuthSession } from "../lib/auth/index.ts";
import { supabase } from "../lib/supabase.ts";
import { sameOriginRequest } from "./helpers/requests.ts";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn() } }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/auth/index.ts")>()),
  getAuthSession: vi.fn(),
}));

const { PATCH: updateStaff } = await import("../app/api/users/route.ts");
const { PATCH: updateMe } = await import("../app/api/users/me/route.ts");

const admin = { ...sampleUser, id: 1, username: "asha", role: "admin" as const };
/** What the database holds now: another admin has just made Ravi an operator. */
const ravi = { ...sampleUser, id: 2, username: "ravi", name: "Ravi Kumr" };

const update = vi.fn();
const filters: unknown[][] = [];
let updateResult: { data: unknown; error: unknown };

beforeEach(() => {
  filters.length = 0;
  updateResult = { data: ravi, error: null };
  update.mockReset().mockImplementation(() => query(() => updateResult));
  vi.mocked(getAuthSession).mockResolvedValue({ user: admin, factory: sampleFactory });
  vi.mocked(supabase.from).mockImplementation(
    () => ({ select: () => query(() => ({ data: ravi, error: null })), update }) as never,
  );
});

function query(result: () => unknown) {
  const builder = {
    eq: (...args: unknown[]) => (filters.push(["eq", ...args]), builder),
    neq: (...args: unknown[]) => (filters.push(["neq", ...args]), builder),
    select: () => builder,
    maybeSingle: async () => result(),
  };
  return builder;
}

const patchStaff = (body: unknown) =>
  updateStaff(sameOriginRequest("/api/users", { method: "PATCH", body }));

test("a name fix writes the name alone, so a role changed meanwhile stays", async () => {
  const res = await patchStaff({ id: 2, name: "Ravi Kumar" });

  expect(res.status).toBe(200);
  expect(update.mock.calls).toStrictEqual([[{ name: "Ravi Kumar" }]]);
  // Never another factory's user, nor one who has become an admin since the check.
  expect(filters).toContainEqual(["eq", "factory_id", sampleFactory.id]);
  expect(filters).toContainEqual(["neq", "role", "admin"]);
});

test("a new password is stored hashed, with nothing else", async () => {
  await patchStaff({ id: 2, password: "new-password" });

  const [columns] = update.mock.calls[0];
  expect(Object.keys(columns)).toEqual(["password_hash"]);
  expect(await argon2.verify(columns.password_hash, "new-password")).toBe(true);
});

test.each([{ id: 2 }, { id: 2, password: "" }])("%j changes nothing and is a 400", async (body) => {
  expect((await patchStaff(body)).status).toBe(400);
  expect(update).not.toHaveBeenCalled();
});

test("a username someone else has is a 409 that names it", async () => {
  updateResult = { data: null, error: { code: "23505", message: "duplicate key" } };

  const res = await patchStaff({ id: 2, username: "jane_op" });
  expect(res.status).toBe(409);
  expect((await res.json()).error).toBe('Username "jane_op" is already taken.');
});

test("saving one's own account never writes a role", async () => {
  updateResult = { data: admin, error: null };

  const res = await updateMe(
    sameOriginRequest("/api/users/me", {
      method: "PATCH",
      body: { name: "Asha Rao", username: "asha", currentPassword: "", password: "" },
    }),
  );
  expect(res.status).toBe(200);
  expect(update.mock.calls).toStrictEqual([[{ name: "Asha Rao", username: "asha" }]]);
  expect(filters).toEqual([
    ["eq", "id", admin.id],
    ["eq", "factory_id", sampleFactory.id],
  ]);
});
