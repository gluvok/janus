import { beforeEach, expect, test, vi } from "vitest";
import {
  AuthError,
  SESSION_COOKIE_NAME,
  getAuthSession,
  hashSessionToken,
} from "../lib/auth/index.ts";

const { lookedUpHashes } = vi.hoisted(() => ({ lookedUpHashes: [] as string[] }));

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
// Every session lookup misses; the test only watches which token hash was asked for.
vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: (_column: string, hash: string) => {
          lookedUpHashes.push(hash);
          return { maybeSingle: async () => ({ data: null, error: null }) };
        },
      }),
    }),
  },
}));

const requestWithCookie = (cookie?: string) =>
  new Request("http://localhost/api", { headers: cookie ? { cookie } : {} });

beforeEach(() => {
  lookedUpHashes.length = 0;
});

test("the session token is read out of the Cookie header and URL-decoded", async () => {
  const header = `sidebar_state=true; ${SESSION_COOKIE_NAME}=abc%20def; theme=dark`;

  await expect(getAuthSession(requestWithCookie(header))).rejects.toBeInstanceOf(AuthError);
  expect(lookedUpHashes).toEqual([hashSessionToken("abc def")]);
});

test("a request without the session cookie is unauthorized without a lookup", async () => {
  for (const header of [undefined, "", "sidebar_state=true", `x${SESSION_COOKIE_NAME}=abc`]) {
    await expect(getAuthSession(requestWithCookie(header))).rejects.toMatchObject({
      statusCode: 401,
    });
  }
  expect(lookedUpHashes).toEqual([]);
});
