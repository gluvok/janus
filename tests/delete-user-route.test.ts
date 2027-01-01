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

const { DELETE } = await import("../app/api/users/route.ts");

const admin = { ...sampleUser, id: 1, role: "admin" as const };
const remove = vi.fn();
const filters: unknown[][] = [];
let lookup: { data: unknown; error: unknown };
let deletion: { data: unknown; error: unknown };

function query(result: () => unknown) {
  const builder = {
    eq: (...args: unknown[]) => (filters.push(["eq", ...args]), builder),
    neq: (...args: unknown[]) => (filters.push(["neq", ...args]), builder),
    select: () => builder,
    maybeSingle: async () => result(),
  };
  return builder;
}

beforeEach(() => {
  filters.length = 0;
  lookup = { data: { role: "operator" }, error: null };
  deletion = { data: { id: 2 }, error: null };
  remove.mockReset().mockImplementation(() => {
    filters.length = 0;
    return query(() => deletion);
  });
  vi.mocked(getAuthSession).mockResolvedValue({ user: admin, factory: sampleFactory });
  vi.mocked(supabase.from).mockImplementation(
    () => ({ select: () => query(() => lookup), delete: remove }) as never,
  );
});

const deleteUser = (body: unknown) =>
  DELETE(sameOriginRequest("/api/users", { method: "DELETE", body }));

test("deletes one user of the admin's own factory, never an admin", async () => {
  const res = await deleteUser({ id: 2 });
  expect(res.status).toBe(200);
  // Again in the write, in case the account was promoted after the check.
  expect(filters).toEqual([
    ["eq", "id", 2],
    ["eq", "factory_id", sampleFactory.id],
    ["neq", "role", "admin"],
  ]);
});

test.each([{ ids: [2, 3] }, { id: [2, 3] }, {}])(
  "%j is a 400 and deletes nothing",
  async (body) => {
    expect((await deleteUser(body)).status).toBe(400);
    expect(remove).not.toHaveBeenCalled();
  },
);

test("one's own account and another admin's are refused", async () => {
  expect((await deleteUser({ id: admin.id })).status).toBe(400);
  lookup = { data: { role: "admin" }, error: null };
  expect((await deleteUser({ id: 3 })).status).toBe(403);
  expect(remove).not.toHaveBeenCalled();
});

test("a user who is gone, before or during the request, is a 404", async () => {
  deletion = { data: null, error: null };
  expect((await deleteUser({ id: 2 })).status).toBe(404);
  lookup = { data: null, error: null };
  expect((await deleteUser({ id: 2 })).status).toBe(404);
});

test("a user with records is kept, and the answer says why", async () => {
  deletion = { data: null, error: { code: "23503", message: "foreign key" } };
  const res = await deleteUser({ id: 2 });
  expect(res.status).toBe(409);
  expect((await res.json()).error).toContain("manual entries, change records or support requests");
});
