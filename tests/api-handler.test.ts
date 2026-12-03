import { expect, test, vi } from "vitest";
import { parseJsonBody } from "../lib/api/request.ts";
import { getSessionUser } from "../lib/auth/index.ts";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
// Every session lookup fails, as it does when the database cannot be reached.
vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: null, error: { message: "timeout" } }) }),
      }),
    }),
  },
}));

const post = (contentType: string | null, body: string) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: contentType ? { "content-type": contentType } : {},
    body,
  });

test("a JSON body is read only when it is sent as application/json", async () => {
  const body = JSON.stringify({ id: 1 });

  expect(await parseJsonBody(post("application/json", body))).toEqual({ id: 1 });
  expect(await parseJsonBody(post("application/json; charset=utf-8", body))).toEqual({ id: 1 });
  // What a cross-site HTML form can send without a preflight.
  expect(await parseJsonBody(post("text/plain", body))).toBeNull();
  expect(await parseJsonBody(post("application/x-www-form-urlencoded", body))).toBeNull();
});

test("a malformed JSON body reads as null", async () => {
  expect(await parseJsonBody(post("application/json", "{"))).toBeNull();
});

test("a session lookup that fails is an error, not a signed-out user", async () => {
  await expect(getSessionUser("some-token")).rejects.toThrow("Session lookup failed");
});
