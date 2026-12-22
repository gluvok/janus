import { expect, test, vi } from "vitest";
import { NextRequest } from "next/server";
import { getRedirectUrl, unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { isFactoryApi } from "../lib/proxy/routes.ts";
import { freshIp } from "./helpers/requests.ts";

// No session exists, so every token reads as signed out.
vi.mock("@/lib/supabase", async () => ({
  supabase: (await import("./helpers/supabase.ts")).sessionLookupClient({
    data: null,
    error: null,
  }),
}));

const { config, proxy } = await import("../proxy.ts");

const matches = (url: string, headers?: Record<string, string>) =>
  unstable_doesMiddlewareMatch({ config, url, headers });

test("the proxy runs on pages and API routes but not on static files", () => {
  expect(matches("/")).toBe(true);
  expect(matches("/entries")).toBe(true);
  expect(matches("/api/centers")).toBe(true);
  expect(matches("/_next/static/chunks/app.js")).toBe(false);
  expect(matches("/robots.txt")).toBe(false);
  expect(matches("/apple-icon.png")).toBe(false);
});

test("prefetches skip the proxy and its session lookup", () => {
  expect(matches("/entries", { "next-router-prefetch": "1" })).toBe(false);
  expect(matches("/entries", { purpose: "prefetch" })).toBe(false);
});

// Any client can send the prefetch headers, so they must not let API calls skip the
// signed-out rate limit in front of the session lookup.
test("prefetch headers don't let API routes skip the proxy", () => {
  expect(matches("/api/entries/automatic", { "next-router-prefetch": "1" })).toBe(true);
  expect(matches("/api/centers", { purpose: "prefetch" })).toBe(true);
});

const signedOut = (path: string) =>
  proxy(
    new NextRequest(`http://localhost${path}`, {
      headers: { "x-forwarded-for": freshIp("10.1.0"), cookie: "mesto_session=stale" },
    }),
  );

test("a signed-out page request goes to login and keeps where it was going", async () => {
  const response = await signedOut("/entries?page=2");
  expect(getRedirectUrl(response)).toBe("http://localhost/login?next=%2Fentries%3Fpage%3D2");
  // The stale cookie is cleared so the next request doesn't look it up again.
  expect(response.headers.get("set-cookie")).toMatch(/mesto_session=;/);
});

test("an API request without a session cookie is a 401, not a redirect", async () => {
  const response = await proxy(
    new NextRequest("http://localhost/api/centers", { headers: { "x-forwarded-for": "10.1.1.1" } }),
  );
  expect(response.status).toBe(401);
  expect(getRedirectUrl(response)).toBeNull();
});

// The route looks the session up itself, so the proxy must not spend a second lookup on it.
test("an API request with a session cookie passes through without a lookup", async () => {
  const { supabase } = await import("@/lib/supabase");
  const from = vi.spyOn(supabase, "from");
  const response = await signedOut("/api/centers");
  expect(response.status).toBe(200);
  expect(from).not.toHaveBeenCalled();
});

test("the proxy lets factory GETs under /api/v1 through to the route, which checks the key", () => {
  for (const path of [
    "weighments/automatic",
    "weighments/manual",
    "entries/automatic",
    "entries/manual",
  ]) {
    expect(isFactoryApi(new NextRequest(`http://localhost/api/v1/${path}`))).toBe(true);
  }
  expect(
    isFactoryApi(new NextRequest("http://localhost/api/v1/entries/manual", { method: "POST" })),
  ).toBe(false);
  // The mode is part of the path: the bare lists no longer exist.
  expect(isFactoryApi(new NextRequest("http://localhost/api/v1/weighments"))).toBe(false);
  expect(isFactoryApi(new NextRequest("http://localhost/api/v10/entries"))).toBe(false);
  expect(isFactoryApi(new NextRequest("http://localhost/api/v1/anything"))).toBe(false);
  expect(isFactoryApi(new NextRequest("http://localhost/api/weighments/automatic"))).toBe(false);
});
