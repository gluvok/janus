import fc from "fast-check";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { normalizePath } from "@/server/guard/public-paths";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  enforceRateLimit: vi.fn(async (_name: string, _key: string): Promise<Response | null> => null),
}));

vi.mock("void", () => ({ defineMiddleware: <T>(handler: T) => handler }));
vi.mock("void/auth", () => ({ getUser: mocks.getUser }));
vi.mock("@/server/rate-limit/enforce", () => ({
  clientIp: (request: Request) => request.headers.get("CF-Connecting-IP") ?? "unknown",
  enforceRateLimit: mocks.enforceRateLimit,
}));

const { default: guardMiddleware } = await import("../../middleware/01.guard");

// The slice of Void's (Hono) context the guard uses; the real one needs a Worker.
type FakeContext = {
  req: { raw: Request; method: string; url: string };
  set: (key: string, value: unknown) => void;
  json: (body: unknown, status?: number, headers?: Record<string, string>) => Response;
  text: (body: string, status?: number, headers?: Record<string, string>) => Response;
  redirect: (location: string, status?: number) => Response;
};
const guard = guardMiddleware as unknown as (
  c: FakeContext,
  next: () => Promise<void>,
) => Promise<Response | void>;

const ORIGIN = "http://localhost";
const ADMIN = {
  id: "u1",
  name: "Admin One",
  username: "admin1",
  displayUsername: "admin1",
  email: "admin1@placeholder.invalid",
  emailVerified: false,
  role: "admin",
  factoryId: 1,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

let ip = 0;
async function run(path: string, init: { method?: string; headers?: Record<string, string> } = {}) {
  const request = new Request(`${ORIGIN}${path}`, {
    method: init.method ?? "GET",
    headers: { "CF-Connecting-IP": `10.1.0.${++ip}`, ...init.headers },
  });
  const shared = new Map<string, unknown>();
  const next = vi.fn(async () => {});
  const c: FakeContext = {
    req: { raw: request, method: request.method, url: request.url },
    set: (key, value) => void shared.set(key, value),
    json: (body, status = 200, headers) => Response.json(body, { status, headers }),
    text: (body, status = 200, headers) => new Response(body, { status, headers }),
    redirect: (location, status = 302) => new Response(null, { status, headers: { location } }),
  };
  const response = await guard(c, next);
  return { response, passed: next.mock.calls.length === 1, shared: shared.get("shared") };
}

const signedIn = () => mocks.getUser.mockReturnValue(ADMIN);
const signedOut = () => mocks.getUser.mockReturnValue(null);

beforeEach(() => {
  mocks.getUser.mockReset();
  mocks.enforceRateLimit.mockReset();
  mocks.enforceRateLimit.mockResolvedValue(null);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const NOT_FOUND_PATHS = [
  "/API/auth/update-user",
  "/api/auth//update-user",
  "/api/auth/update-user/",
  "/api/auth/sign-out",
  "/api/auth/callback/x",
  "/api/auth/reset-password/abc",
  "/api/auth/%E0%A4%A",
];
// Better Auth's own sign-in must only be reached through /api/login.
const SIGN_IN_VARIANTS = [
  "/api/auth/sign-in/username",
  "/API/AUTH/SIGN-IN/USERNAME",
  "/api/auth/sign-in/username/",
  "/api/auth//sign-in/username",
  "//api/auth/sign-in//username",
  "/api/auth/sign%2Din/username",
  "/api/auth/sign%2din/username",
];

for (const [label, setUser] of [
  ["signed in", signedIn],
  ["signed out", signedOut],
] as const) {
  test(`blocked Better Auth paths are 404 when ${label}`, async () => {
    setUser();
    for (const path of NOT_FOUND_PATHS) {
      const { response, passed } = await run(path);
      expect(passed, path).toBe(false);
      expect(response?.status, path).toBe(404);
      expect(await response?.json()).toEqual({ error: "Not found" });
    }
    for (const path of SIGN_IN_VARIANTS) {
      const { response, passed } = await run(path, { method: "POST", headers: { origin: ORIGIN } });
      expect(passed, path).toBe(false);
      expect(response?.status, path).toBe(404);
    }
    expect(mocks.enforceRateLimit).not.toHaveBeenCalled();
  });
}

test("get-session still reaches Better Auth, signed in or out", async () => {
  signedOut();
  expect((await run("/api/auth/get-session")).passed).toBe(true);
  signedIn();
  expect((await run("/api/auth/get-session")).passed).toBe(true);
});

test("invariant: every normalised /api/auth path but get-session is 404, even signed in", async () => {
  signedIn();
  const word = (w: string) =>
    fc
      .array(fc.boolean(), { minLength: w.length, maxLength: w.length })
      .map((up) => [...w].map((ch, i) => (up[i] ? ch.toUpperCase() : ch)).join(""));
  const slashes = fc.integer({ min: 1, max: 3 }).map((n) => "/".repeat(n));
  const tail = fc
    .constantFrom(
      "get-session",
      "update-user",
      "sign-out",
      "sign-in/username",
      "callback/x",
      "reset-password/abc",
      "get-session/x",
      "list-sessions",
    )
    .chain((t) => fc.tuple(word(t), fc.boolean()))
    .map(([t, encode]) => (encode ? t.replaceAll("-", "%2D") : t));
  const path = fc
    .tuple(
      slashes,
      word("api"),
      slashes,
      word("auth"),
      slashes,
      tail,
      fc.constantFrom("", "/", "//"),
    )
    .map((parts) => parts.join(""));

  const seen = { blocked: 0, allowed: 0 };
  await fc.assert(
    fc.asyncProperty(path, fc.constantFrom("GET", "POST"), async (p, method) => {
      const normalized = normalizePath(new URL(`${ORIGIN}${p}`).pathname);
      const { response, passed } = await run(p, { method, headers: { origin: ORIGIN } });
      if (normalized?.startsWith("/api/auth/") && normalized !== "/api/auth/get-session") {
        seen.blocked++;
        expect(response?.status).toBe(404);
        expect(passed).toBe(false);
      } else {
        seen.allowed++;
        expect(passed).toBe(true);
      }
    }),
    { numRuns: 300 },
  );
  expect(seen.blocked).toBeGreaterThan(0);
  expect(seen.allowed).toBeGreaterThan(0);
});

test("cross-origin or Origin-less writes to /api are 403 before the session is read", async () => {
  signedIn();
  const cases: [string, string, Record<string, string>][] = [
    ["POST", "/api/login", { origin: "https://evil.example" }],
    ["POST", "/api/login", {}],
    ["POST", "/api/logout", { origin: "https://evil.example" }],
    ["POST", "/api/quiet-harbor-gate/verify", { origin: "https://evil.example" }],
    ["PATCH", "/api/entries/automatic", { origin: "https://evil.example" }],
    ["DELETE", "/api/users/1", {}],
    ["PUT", "/API/users/1", { origin: "https://evil.example" }],
  ];
  for (const [method, path, headers] of cases) {
    const { response, passed } = await run(path, { method, headers });
    expect(passed, `${method} ${path}`).toBe(false);
    expect(response?.status, `${method} ${path}`).toBe(403);
    expect(await response?.json()).toEqual({ error: "Cross-origin request blocked." });
  }
  expect(mocks.getUser).not.toHaveBeenCalled();
});

test("same-origin writes, reads and the device POST pass the origin check", async () => {
  signedOut();
  expect((await run("/api/login", { method: "POST", headers: { origin: ORIGIN } })).passed).toBe(
    true,
  );
  expect((await run("/api/entries/automatic", { method: "POST" })).passed).toBe(true);
  expect(
    (await run("/api/quiet-harbor-gate/verify", { method: "POST", headers: { origin: ORIGIN } }))
      .passed,
  ).toBe(true);
  signedIn();
  expect(
    (await run("/api/users/1", { method: "DELETE", headers: { origin: ORIGIN } })).passed,
  ).toBe(true);
  expect((await run("/api/centers", { headers: { origin: "https://evil.example" } })).passed).toBe(
    true,
  );
});

test("a failed session lookup is 503 with Retry-After, logged once, with no internal detail", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.getUser.mockImplementation(() => {
    throw new Error("D1_ERROR: secret internal detail");
  });

  const api = (await run("/api/dashboard")).response;
  expect(api?.status).toBe(503);
  expect(api?.headers.get("Retry-After")).toBe("5");
  expect(await api?.json()).toEqual({
    error: "Service temporarily unavailable. Please try again.",
  });
  expect(log).toHaveBeenCalledTimes(1);

  const page = (await run("/entries")).response;
  expect(page?.status).toBe(503);
  expect(page?.headers.get("Retry-After")).toBe("5");
  expect(await page?.text()).toBe("Service temporarily unavailable. Please try again.");
  expect(log).toHaveBeenCalledTimes(2);
  expect(mocks.enforceRateLimit).not.toHaveBeenCalled();
});

test("a signed-out page request spends the anonymous limit, then goes to login with next", async () => {
  signedOut();
  const { response, passed, shared } = await run("/entries?page=2");
  expect(passed).toBe(false);
  expect(response?.status).toBe(302);
  expect(response?.headers.get("location")).toBe("/login?next=%2Fentries%3Fpage%3D2");
  expect(mocks.enforceRateLimit).toHaveBeenCalledExactlyOnceWith("anonymous", `10.1.0.${ip}`);
  expect(shared).toEqual({ user: null });

  expect((await run("/")).response?.headers.get("location")).toBe("/login");
});

test("a signed-out API request spends the anonymous limit, then is a 401, not a redirect", async () => {
  signedOut();
  const { response } = await run("/api/centers");
  expect(response?.status).toBe(401);
  expect(response?.headers.get("location")).toBeNull();
  expect(await response?.json()).toEqual({ error: "Unauthorized" });
  expect(mocks.enforceRateLimit).toHaveBeenCalledExactlyOnceWith("anonymous", `10.1.0.${ip}`);
});

test("a signed-out caller over the anonymous limit gets the limiter's 429", async () => {
  signedOut();
  const limited = Response.json(
    { error: "Too many requests. Try again in 60 seconds." },
    {
      status: 429,
      headers: { "Retry-After": "60" },
    },
  );
  mocks.enforceRateLimit.mockResolvedValueOnce(limited);
  expect((await run("/api/centers")).response).toBe(limited);
  mocks.enforceRateLimit.mockResolvedValueOnce(limited);
  expect((await run("/entries")).response).toBe(limited);
});

test("public paths pass signed out without spending the anonymous limit", async () => {
  signedOut();
  for (const [method, path] of [
    ["GET", "/login"],
    ["GET", "/api/health"],
    ["GET", "/quiet-harbor-gate"],
    ["GET", "/api/quiet-harbor-gate/factories"],
  ]) {
    expect((await run(path, { method })).passed, path).toBe(true);
  }
  expect(mocks.enforceRateLimit).not.toHaveBeenCalled();
});

// MIG's middleware matcher skips these files in public/; the signed-out login page loads logo.png.
const PUBLIC_FILES = ["/favicon.ico", "/logo.png", "/icon.png", "/apple-icon.png", "/robots.txt"];

test("the files in public/ pass signed out on GET and HEAD only, by exact path", async () => {
  signedOut();
  for (const path of PUBLIC_FILES) {
    for (const method of ["GET", "HEAD"]) {
      expect((await run(path, { method })).passed, `${method} ${path}`).toBe(true);
    }
  }
  expect(mocks.enforceRateLimit).not.toHaveBeenCalled();

  // The guard matches public entries on the raw path, so an upper-case variant is not public.
  for (const path of [
    "/robots.txt/x",
    "/logo.png.php",
    "/LOGO.PNG",
    "/logo.png/",
    "/%72obots.txt",
    "//robots.txt",
    "/robots.txt;x",
  ]) {
    const { response, passed } = await run(path);
    expect(passed, path).toBe(false);
    expect(response?.status, path).toBe(302);
  }
  for (const path of PUBLIC_FILES) {
    const { passed } = await run(path, { method: "POST", headers: { origin: ORIGIN } });
    expect(passed, `POST ${path}`).toBe(false);
  }
});

// The router is case-sensitive and keeps %2F, so it sees a different path than the normalised
// one: only the exact public path may skip the session check.
test("a non-canonical variant of a public path is not public", async () => {
  signedOut();
  for (const path of ["/API/ENTRIES/AUTOMATIC", "/api/entries/automatic%2F"]) {
    mocks.enforceRateLimit.mockClear();
    const { response, passed } = await run(path, { method: "POST", headers: { origin: ORIGIN } });
    expect(passed, path).toBe(false);
    expect(response?.status, path).toBe(401);
    expect(mocks.enforceRateLimit, path).toHaveBeenCalledExactlyOnceWith(
      "anonymous",
      `10.1.0.${ip}`,
    );
  }

  mocks.enforceRateLimit.mockClear();
  const login = await run("/LOGIN");
  expect(login.passed).toBe(false);
  expect(login.response?.status).toBe(302);
  expect(mocks.enforceRateLimit).toHaveBeenCalledOnce();

  mocks.enforceRateLimit.mockClear();
  expect((await run("/api/entries/automatic", { method: "POST" })).passed).toBe(true);
  expect((await run("/login")).passed).toBe(true);
  expect(mocks.enforceRateLimit).not.toHaveBeenCalled();
});

// Void checks its own token on its cron trigger, so the guard hands it over untouched.
test("Void's cron trigger reaches Void without a session; only the exact POST", async () => {
  signedOut();
  expect((await run("/__void/scheduled", { method: "POST" })).passed).toBe(true);
  expect(mocks.enforceRateLimit).not.toHaveBeenCalled();

  for (const [path, method] of [
    ["/__void/scheduled", "GET"],
    ["/__VOID/scheduled", "POST"],
    ["/__void/scheduled/", "POST"],
  ]) {
    expect((await run(path, { method })).passed, `${method} ${path}`).toBe(false);
  }
});

// The device exemption is for the exact path only; a variant gets the normal origin check.
test("a non-canonical device path gets the origin check", async () => {
  signedIn();
  for (const headers of [{ origin: "https://evil.example" }, {}] as Record<string, string>[]) {
    const { response, passed } = await run("/API/ENTRIES/AUTOMATIC", { method: "POST", headers });
    expect(passed).toBe(false);
    expect(response?.status).toBe(403);
    expect(await response?.json()).toEqual({ error: "Cross-origin request blocked." });
  }
  expect((await run("/api/entries/automatic", { method: "POST" })).passed).toBe(true);
});

test("a signed-in request passes with only the shared user fields", async () => {
  signedIn();
  const { passed, shared } = await run("/entries");
  expect(passed).toBe(true);
  expect(shared).toEqual({
    user: { id: "u1", name: "Admin One", username: "admin1", role: "admin", factoryId: 1 },
  });
});

test("a signed-in /login goes to the sanitised next", async () => {
  signedIn();
  const location = async (path: string) => {
    const { response, passed } = await run(path);
    expect(passed, path).toBe(false);
    expect(response?.status, path).toBe(302);
    return response?.headers.get("location");
  };
  expect(await location("/login?next=%2Fentries%3Fpage%3D2")).toBe("/entries?page=2");
  expect(await location("/login")).toBe("/");
  expect(await location("/login?next=https://evil.example/")).toBe("/");
  expect(await location("/login?next=//evil.example")).toBe("/");
  expect(await location("/login?next=/login")).toBe("/");
  expect(await location("/login/?next=/centers")).toBe("/centers");
});

test("Vite source paths pass signed out only in dev", async () => {
  signedOut();
  expect((await run("/src/styles.css")).passed).toBe(true);
  expect(mocks.enforceRateLimit).not.toHaveBeenCalled();

  vi.stubEnv("DEV", false);
  const { response } = await run("/src/styles.css");
  expect(response?.status).toBe(302);
});

test("factory /api/v1 GET routes and key-bearing photo GETs pass signed out by exact path", async () => {
  signedOut();
  for (const path of [
    "/api/v1/weighments/automatic",
    "/api/v1/weighments/manual",
    "/api/v1/entries/automatic",
    "/api/v1/entries/manual",
  ]) {
    expect((await run(path)).passed, path).toBe(true);
  }
  expect((await run("/API/v1/weighments/automatic")).passed).toBe(false);
  expect((await run("/api/v1/weighments")).passed).toBe(false);

  // Without x-api-key, signed-out photo fetches are rejected with 401.
  const noKey = await run("/api/photos/1/in-1.jpg");
  expect(noKey.passed).toBe(false);
  expect(noKey.response?.status).toBe(401);

  // With x-api-key on canonical GET /api/photos/<factoryId>/<file>, the route checks the key.
  mocks.enforceRateLimit.mockClear();
  const withKey = await run("/api/photos/1/in-1.jpg", { headers: { "x-api-key": "a".repeat(64) } });
  expect(withKey.passed).toBe(true);
  expect(mocks.enforceRateLimit).not.toHaveBeenCalled();

  expect(
    (await run("/API/photos/1/in-1.jpg", { headers: { "x-api-key": "a".repeat(64) } })).passed,
  ).toBe(false);
});
