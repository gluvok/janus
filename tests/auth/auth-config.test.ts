import { getEndpoints } from "better-auth/api";
import { username } from "better-auth/plugins";
import type { BetterAuthOptions } from "better-auth";
import type { AuthUser } from "void/auth";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import authConfig from "../../auth.ts";

vi.mock("void/auth", () => ({ defineAuth: <T>(config: T) => config }));

const ALLOWED = ["/sign-in/username", "/get-session"];

// Void's own defaults (better-auth-shared: resolveVoidAuthOptions): no plugins, no session block.
const defaults: BetterAuthOptions = {
  baseURL: "http://localhost:5173",
  basePath: "/api/auth",
  secret: "test-secret-test-secret-test-secret",
  emailAndPassword: { enabled: true },
  trustedOrigins: ["http://localhost:5173"],
};

function resolve() {
  return authConfig({
    defaults,
    env: {},
    dialect: "sqlite",
    request: new Request("http://localhost:5173/api/auth/get-session"),
  });
}

/** Every path the installed Better Auth router serves with the username plugin. */
function installedPaths(): string[] {
  const { api } = getEndpoints(Promise.resolve({} as never), { plugins: [username()] });
  return Object.values(api)
    .map((endpoint) => endpoint.path)
    .filter((path): path is string => typeof path === "string");
}

describe("auth.ts", () => {
  it("disables every installed Better Auth endpoint except username sign-in and get-session", () => {
    const disabled = resolve().disabledPaths ?? [];
    const expected = installedPaths().filter((path) => !ALLOWED.includes(path));

    expect([...disabled].sort()).toEqual([...new Set(expected)].sort());
    for (const path of [
      "/update-user",
      "/change-password",
      "/sign-out",
      "/sign-up/email",
      "/sign-in/email",
      "/is-username-available",
      "/list-sessions",
      "/revoke-sessions",
      "/delete-user",
    ]) {
      expect(disabled).toContain(path);
    }
    expect(disabled).not.toContain("/sign-in/username");
    expect(disabled).not.toContain("/get-session");
  });

  it("configures the username plugin for 3-50 characters of letters, digits, _ . -", async () => {
    const plugin = resolve().plugins?.find((p) => p.id === "username") as
      | ReturnType<typeof username>
      | undefined;
    const options = plugin?.options;

    expect(options?.minUsernameLength).toBe(3);
    expect(options?.maxUsernameLength).toBe(50);
    const validate = options?.usernameValidator;
    expect(validate).toBeTypeOf("function");
    expect(await validate?.("Factory-1_admin.x")).toBe(true);
    expect(await validate?.("has space")).toBe(false);
    expect(await validate?.("ümlaut")).toBe(false);
    expect(await validate?.("semi;colon")).toBe(false);
  });

  it("keeps the session cookie cache off, so a revoked session is never served from a cookie", () => {
    expect(resolve().session?.cookieCache?.enabled).toBe(false);
  });

  it("keeps Void's defaults and the staff fields", () => {
    const resolved = resolve();
    expect(resolved.basePath).toBe("/api/auth");
    expect(resolved.emailAndPassword).toMatchObject({ enabled: true, disableSignUp: true });
    expect(resolved.user?.additionalFields?.role).toMatchObject({ input: false });
    expect(resolved.user?.additionalFields?.factoryId).toMatchObject({ input: false });
  });

  it("types AuthUser with the username plugin fields", () => {
    expectTypeOf<AuthUser>().toHaveProperty("username");
    expectTypeOf<AuthUser>().toHaveProperty("displayUsername");
    expectTypeOf<AuthUser["username"]>().toEqualTypeOf<string | null | undefined>();
  });
});
