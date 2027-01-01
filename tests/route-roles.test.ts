import { expect, test, vi } from "vitest";
import { getAuthSession } from "../lib/auth/index.ts";
import { supabase } from "../lib/supabase.ts";
import { sameOriginRequest } from "./helpers/requests.ts";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/auth/index.ts")>()),
  getAuthSession: vi.fn(),
}));

const users = await import("../app/api/users/route.ts");
const routes = {
  "void an automatic entry": (await import("../app/api/entries/automatic/void/route.ts")).POST,
  "void a manual entry": (await import("../app/api/entries/manual/void/route.ts")).POST,
  "void an automatic weighment": (await import("../app/api/weighments/automatic/void/route.ts"))
    .POST,
  "void a manual weighment": (await import("../app/api/weighments/manual/void/route.ts")).POST,
  "add a user": users.POST,
  "edit a user": users.PATCH,
  "delete a user": users.DELETE,
};

test.each(Object.entries(routes))("an operator can't %s", async (_, route) => {
  vi.mocked(getAuthSession).mockResolvedValue({ user: sampleUser, factory: sampleFactory });

  const res = await route(sameOriginRequest("/api", { body: {} }));

  expect(res.status).toBe(403);
  expect(supabase.from).not.toHaveBeenCalled();
  expect(supabase.rpc).not.toHaveBeenCalled();
});
