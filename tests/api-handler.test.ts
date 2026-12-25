import { expect, test, vi } from "vitest";
import { assertSameOrigin, parseJsonBody } from "../lib/api/request.ts";
import { getSessionUser } from "../lib/auth/index.ts";
import { issueSessionToken } from "./helpers/session-token.ts";

// Every session lookup fails, as it does when the database cannot be reached.
vi.mock("@/lib/supabase", async () => ({
  supabase: (await import("./helpers/supabase.ts")).sessionLookupClient({
    data: null,
    error: { message: "timeout" },
  }),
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
  vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
  const { token } = await issueSessionToken();
  await expect(getSessionUser(token)).rejects.toThrow("Session lookup failed");
});

const request = (method: string, headers: Record<string, string>) =>
  new Request("http://localhost/api", { method, headers });

test("a state-changing request must come from this site's own origin", () => {
  const host = { host: "mesto.example" };

  expect(() =>
    assertSameOrigin(request("POST", { ...host, origin: "https://mesto.example" })),
  ).not.toThrow();
  expect(() =>
    assertSameOrigin(request("DELETE", { ...host, origin: "https://evil.example" })),
  ).toThrow("Cross-origin request blocked");
  // Browsers always send Origin on POST, PATCH and DELETE, so a missing one is not a browser.
  expect(() => assertSameOrigin(request("PATCH", host))).toThrow("Cross-origin request blocked");
  // Behind a proxy the public host arrives in x-forwarded-host.
  expect(() =>
    assertSameOrigin(
      request("POST", {
        host: "internal:3000",
        "x-forwarded-host": "mesto.example",
        origin: "https://mesto.example",
      }),
    ),
  ).not.toThrow();
  // A chain of proxies lists every host; the first is the one the browser asked for.
  expect(() =>
    assertSameOrigin(
      request("POST", {
        host: "internal:3000",
        "x-forwarded-host": "mesto.example, edge.internal",
        origin: "https://mesto.example",
      }),
    ),
  ).not.toThrow();
  // Reads change nothing, and same-origin GETs don't always carry Origin.
  expect(() => assertSameOrigin(request("GET", host))).not.toThrow();
});

test("a device key lookup that fails is a 500 and doesn't count as a wrong key", async () => {
  const { handleDeviceApiRoute } = await import("../lib/api/key-route-handlers.ts");
  const { deviceKeyFailureLimiter } = await import("../lib/rate-limit/index.ts");
  const route = handleDeviceApiRoute(async () => {
    throw new Error("unreachable");
  });
  const deviceRequest = () =>
    new Request("http://localhost/api/entries/automatic", {
      method: "POST",
      headers: { "x-api-key": "a".repeat(64), "x-forwarded-for": "10.9.0.1" },
    });

  // A database outage must not lock every weighbridge behind the site's address out.
  for (let i = 0; i <= deviceKeyFailureLimiter.memory.points; i++) {
    expect((await route(deviceRequest())).status).toBe(500);
  }
});
