import { describe, expect, it, vi } from "vitest";

vi.mock("void/config", () => ({ defineConfig: <T>(config: T) => config }));
vi.mock("void/env", () => ({ defineEnv: <T>(schema: T) => schema }));

const { default: config } = await import("../../void.config.ts");
const { default: envSchema } = await import("../../env.ts");

// `defineConfig` is mocked as identity, so the default export is the raw config literal.
const headers = (config as { routing?: { headers?: Record<string, string[]> } }).routing?.headers;
const globalHeaders = headers?.["/*"] ?? [];

const STATIC_HEADERS = [
  "X-Content-Type-Options: nosniff",
  "X-Frame-Options: SAMEORIGIN",
  "Referrer-Policy: strict-origin-when-cross-origin",
  "Permissions-Policy: camera=(), microphone=(), geolocation=()",
  "X-DNS-Prefetch-Control: off",
  "Strict-Transport-Security: max-age=31536000; includeSubDomains",
];

const CSP_PREFIX = "Content-Security-Policy-Report-Only: ";

describe("void.config.ts security headers", () => {
  it.each(STATIC_HEADERS)("sets %s on /*", (header) => {
    expect(globalHeaders).toContain(header);
  });

  it("sets exactly the six static headers plus one report-only CSP", () => {
    expect(globalHeaders).toHaveLength(STATIC_HEADERS.length + 1);
    expect(globalHeaders.filter((h) => h.startsWith(CSP_PREFIX))).toHaveLength(1);
  });

  it("sets a report-only CSP that has no storage origins and never enforces", () => {
    const csp = globalHeaders.find((h) => h.startsWith(CSP_PREFIX));
    expect(csp).toBeDefined();
    const policy = (csp ?? "").slice(CSP_PREFIX.length);
    expect(policy.split("; ")).toEqual([
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
    ]);
    expect(policy).not.toMatch(/https?:|supabase|r2|unsafe-eval/i);
    expect(globalHeaders.some((h) => h.startsWith("Content-Security-Policy: "))).toBe(false);
  });
});

describe("void.config.ts database", () => {
  it("turns read replication off", () => {
    const database = (config as { database?: { readReplication?: unknown } }).database;
    expect(database?.readReplication).toBe(false);
  });
});

describe("env.ts schema", () => {
  const schema = envSchema as unknown as Record<
    string,
    { safeParse(v: unknown): { success: boolean } }
  >;

  it("rejects an empty ADMIN_PANEL_PASSWORD", () => {
    expect(schema.ADMIN_PANEL_PASSWORD.safeParse("").success).toBe(false);
  });

  it("accepts a non-empty ADMIN_PANEL_PASSWORD", () => {
    expect(schema.ADMIN_PANEL_PASSWORD.safeParse("x").success).toBe(true);
  });

  it("declares only ADMIN_PANEL_PASSWORD (no Supabase, Upstash, R2 or NODE_ENV keys)", () => {
    expect(Object.keys(schema)).toEqual(["ADMIN_PANEL_PASSWORD"]);
  });
});
