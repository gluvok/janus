import { beforeEach, expect, test, vi } from "vitest";
import { getAuthSession } from "../lib/auth/index.ts";
import { freshIp } from "./helpers/requests.ts";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

const single = vi.hoisted(() => vi.fn());
const select = vi.hoisted(() => vi.fn(() => ({ single })));
const eq = vi.hoisted(() => vi.fn(() => ({ select })));
const update = vi.hoisted(() => vi.fn(() => ({ eq })));

vi.mock("@/lib/supabase", () => ({ supabase: { from: () => ({ update }) } }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/auth/index.ts")>()),
  getAuthSession: vi.fn(),
}));

const { PATCH } = await import("../app/api/factories/route.ts");

function patchFactory(body: unknown) {
  return PATCH(
    new Request("http://mesto.example/api/factories", {
      method: "PATCH",
      headers: {
        host: "mesto.example",
        origin: "http://mesto.example",
        "content-type": "application/json",
        "x-forwarded-for": freshIp(),
      },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  vi.mocked(getAuthSession).mockResolvedValue({
    user: { ...sampleUser, role: "admin" },
    factory: sampleFactory,
  });
  update.mockClear();
  eq.mockClear();
  select.mockClear();
  single.mockReset();
});

test("PATCH /api/factories normalizes and updates email", async () => {
  single.mockResolvedValueOnce({
    data: { ...sampleFactory, email: "ops@acme.com" },
    error: null,
  });

  const res = await patchFactory({ email: "  Ops@Acme.COM " });

  expect(res.status).toBe(200);
  expect(update).toHaveBeenCalledWith({ email: "ops@acme.com" });
  expect((await res.json()).data.email).toBe("ops@acme.com");
});

test("PATCH /api/factories returns 409 when email belongs to another factory", async () => {
  single.mockResolvedValueOnce({
    data: null,
    error: {
      code: "23505",
      message: 'duplicate key value violates unique constraint "idx_factories_email_unique"',
    },
  });

  const res = await patchFactory({ email: "taken@example.com" });

  expect(res.status).toBe(409);
  expect((await res.json()).error).toBe(
    "That email is already used by another factory. Enter a different email.",
  );
});

test("PATCH /api/factories stores a blank email as none", async () => {
  single.mockResolvedValueOnce({ data: { ...sampleFactory, email: null }, error: null });

  const res = await patchFactory({ email: "" });

  expect(res.status).toBe(200);
  expect(update).toHaveBeenCalledWith({ email: null });
});
