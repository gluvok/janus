import { beforeEach, expect, test, vi } from "vitest";
import {
  AuthError,
  SESSION_COOKIE_NAME,
  getAuthSession,
  getSessionUser,
  sha256Hex,
} from "../lib/auth/index.ts";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

const { lookedUpHashes, lookup } = vi.hoisted(() => ({
  lookedUpHashes: [] as string[],
  // Every session lookup misses unless a test sets the row.
  lookup: { data: null as unknown, error: null },
}));

// Outside a request there is nothing to run the expired session's cleanup after.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: vi.fn(),
}));
vi.mock("@/lib/supabase", async () => ({
  supabase: (await import("./helpers/supabase.ts")).sessionLookupClient(lookup, (_column, hash) =>
    lookedUpHashes.push(hash as string),
  ),
}));

const requestWithCookie = (cookie?: string) =>
  new Request("http://localhost/api", { headers: cookie ? { cookie } : {} });

beforeEach(() => {
  lookedUpHashes.length = 0;
  lookup.data = null;
});

test("the session token is read out of the Cookie header and URL-decoded", async () => {
  const header = `sidebar_state=true; ${SESSION_COOKIE_NAME}=abc%20def; theme=dark`;

  await expect(getAuthSession(requestWithCookie(header))).rejects.toBeInstanceOf(AuthError);
  expect(lookedUpHashes).toEqual([sha256Hex("abc def")]);
});

test("a request without the session cookie is unauthorized without a lookup", async () => {
  for (const header of [undefined, "", "sidebar_state=true", `x${SESSION_COOKIE_NAME}=abc`]) {
    await expect(getAuthSession(requestWithCookie(header))).rejects.toMatchObject({
      statusCode: 401,
    });
  }
  expect(lookedUpHashes).toEqual([]);
});

const sessionRow = (expiresInMs: number) => ({
  expires_at: new Date(Date.now() + expiresInMs).toISOString(),
  user: { ...sampleUser, factory: sampleFactory },
});

test("an expired session is refused even while its row still exists", async () => {
  lookup.data = sessionRow(-1000);
  expect(await getSessionUser("token")).toBeNull();
});

test("a live session returns its user and factory", async () => {
  lookup.data = sessionRow(60_000);
  expect(await getSessionUser("token")).toEqual({ user: sampleUser, factory: sampleFactory });
});
