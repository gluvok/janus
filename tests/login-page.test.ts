import { beforeEach, expect, test, vi } from "vitest";
import { getServerSession } from "../lib/auth/index.ts";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn() } }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/auth/index.ts")>()),
  getServerSession: vi.fn(),
}));
const redirect = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ redirect, useRouter: vi.fn() }));

const { default: LoginPage } = await import("../app/(standalone)/login/page.tsx");

const visit = (query: Record<string, string | string[]>) =>
  LoginPage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) });

beforeEach(() => {
  redirect.mockReset().mockImplementation((path: string) => {
    throw new Error(`redirect ${path}`);
  });
});

test.each([
  ["the page they asked for", { next: "/weighments?page=2" }, "/weighments?page=2"],
  ["Home when no page was asked for", {}, "/"],
  ["Home rather than another site", { next: "//evil.example" }, "/"],
  ["Home rather than back to the login", { next: "/login?next=/entries" }, "/"],
  ["Home when the parameter is repeated", { next: ["/entries", "/users"] }, "/"],
])("a signed-in user is sent to %s", async (_, query, target) => {
  vi.mocked(getServerSession).mockResolvedValue({ user: sampleUser, factory: sampleFactory });
  await expect(visit(query as Record<string, string | string[]>)).rejects.toThrow(
    `redirect ${target}`,
  );
});

test("a signed-out user gets the form", async () => {
  vi.mocked(getServerSession).mockResolvedValue(null);
  await expect(visit({ next: "/weighments" })).resolves.toBeTruthy();
  expect(redirect).not.toHaveBeenCalled();
});
