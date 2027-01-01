import { beforeEach, expect, test, vi } from "vitest";
import {
  SESSION_COOKIE_NAME,
  authenticateCenter,
  getAuthSession,
  getSessionUser,
  sha256Hex,
} from "../lib/auth/index.ts";
import { supabase } from "../lib/supabase.ts";
import { issueSessionToken } from "./helpers/session-token.ts";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

const { lookedUpHashes, lookup } = vi.hoisted(() => ({
  lookedUpHashes: new Array<string>(),
  // Every session lookup misses unless a test sets the row.
  lookup: { data: null as unknown, error: null },
}));

// Outside a request there is nothing to run the expired session's cleanup after.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: vi.fn(),
}));
vi.mock("@/lib/supabase", async () => ({
  supabase: (await import("./helpers/supabase.ts")).sessionLookupClient(lookup, (_column, hash) => {
    if (typeof hash === "string") lookedUpHashes.push(hash);
  }),
}));

const requestWithCookie = (cookie?: string) =>
  new Request("http://localhost/api", { headers: cookie ? { cookie } : {} });

beforeEach(() => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
  lookedUpHashes.length = 0;
  lookup.data = null;
});

test("the session token is read out of the Cookie header and URL-decoded", async () => {
  const { token } = await issueSessionToken();
  const encoded = token.replaceAll("-", "%2D");
  const header = `sidebar_state=true; ${SESSION_COOKIE_NAME}=${encoded}; theme=dark`;

  expect(await getAuthSession(requestWithCookie(header))).toBeNull();
  expect(lookedUpHashes).toEqual([sha256Hex(token)]);
});

test("a request without the session cookie is signed out without a lookup", async () => {
  for (const header of [undefined, "", "sidebar_state=true", `x${SESSION_COOKIE_NAME}=abc`]) {
    expect(await getAuthSession(requestWithCookie(header))).toBeNull();
  }
  expect(lookedUpHashes).toEqual([]);
});

const sessionRow = (expiresInMs: number) => ({
  expires_at: new Date(Date.now() + expiresInMs).toISOString(),
  user: { ...sampleUser, factory: sampleFactory },
});

test("an expired session is refused even while its row still exists", async () => {
  const { token } = await issueSessionToken();
  lookup.data = sessionRow(-1000);
  expect(await getSessionUser(token)).toBeNull();
  expect(lookedUpHashes).toEqual([sha256Hex(token)]);
});

test("a token from startSession is looked up by its digest and returns its user and factory", async () => {
  const { token, storedHash } = await issueSessionToken();
  // Nothing in it needs encoding, so the cookie holds exactly the string that was hashed.
  expect(encodeURIComponent(token)).toBe(token);
  expect(storedHash).toBe(sha256Hex(token));

  lookup.data = sessionRow(60_000);
  expect(await getSessionUser(token)).toEqual({ user: sampleUser, factory: sampleFactory });
  expect(lookedUpHashes).toEqual([storedHash]);
});

test("an unsigned or tampered token is refused without a lookup", async () => {
  const { token } = await issueSessionToken();
  const [id, signature] = token.split(".");
  const otherId = "00000000-0000-4000-8000-000000000000";
  // Every lookup would succeed, so only the signature check can refuse these.
  lookup.data = sessionRow(60_000);

  for (const madeUp of [
    "token",
    ".",
    "é.é",
    id,
    `${id}.`,
    `.${signature}`,
    `${otherId}.${signature}`,
    `${id}.${signature.startsWith("A") ? "B" : "A"}${signature.slice(1)}`,
    token.slice(0, -1),
    `${token}.x`,
    `${token}=`,
  ]) {
    expect(await getSessionUser(madeUp), madeUp).toBeNull();
  }
  expect(lookedUpHashes).toEqual([]);
});

test("a token signed with another key is refused without a lookup", async () => {
  const { token } = await issueSessionToken();
  lookup.data = sessionRow(60_000);
  vi.stubEnv("SUPABASE_SECRET_KEY", "rotated-secret");

  expect(await getSessionUser(token)).toBeNull();
  expect(lookedUpHashes).toEqual([]);
});

test("a center's key brings its factory along, with the address its emails go to", async () => {
  const center = { id: 3, factory: { id: 7, name: "Acme", email: "ops@acme.com" } };
  const eq = vi.fn(() => ({ maybeSingle: async () => ({ data: center, error: null }) }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.spyOn(supabase, "from").mockReturnValue({ select } as never);
  const key = "a".repeat(64);

  const request = new Request("http://localhost/api", { headers: { "x-api-key": key } });
  expect(await authenticateCenter(request)).toEqual(center);
  expect(from).toHaveBeenCalledWith("centers");
  expect(select).toHaveBeenCalledWith("id, factory:factories!factory_id(id, name, email)");
  expect(eq).toHaveBeenCalledWith("api_key_hash", sha256Hex(key));
});
