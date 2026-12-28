import { beforeEach, expect, test, vi } from "vitest";
import { getAuthSession } from "../lib/auth/index.ts";
import { supabase } from "../lib/supabase.ts";
import { freshIp } from "./helpers/requests.ts";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

const scheduleManualWeighmentEmail = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase", () => ({ supabase: { rpc: vi.fn() } }));
vi.mock("@/lib/email/notifications", () => ({ scheduleManualWeighmentEmail }));
vi.mock("@/lib/api/r2", () => ({
  r2: { send: async () => ({}) },
  R2_BUCKET: "mesto-photos",
  R2_PUBLIC_URL: "https://photos.example.com",
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/auth/index.ts")>()),
  getAuthSession: vi.fn(),
}));

const { POST } = await import("../app/api/weighments/manual/route.ts");

function postWeighment() {
  const body = new FormData();
  body.set("vehicle_number", "OD02AB1234");
  body.set("in_center_id", "3");
  body.set("out_center_id", "4");
  body.set("in_weight", "18450");
  body.set("out_weight", "7210");
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  body.append("in_images", new File([jpeg], "in.jpg", { type: "image/jpeg" }));
  body.append("out_images", new File([jpeg], "out.jpg", { type: "image/jpeg" }));
  return POST(
    new Request("http://mesto.example/api/weighments/manual", {
      method: "POST",
      headers: {
        host: "mesto.example",
        origin: "http://mesto.example",
        "x-forwarded-for": freshIp(),
      },
      body,
    }),
  );
}

beforeEach(() => {
  scheduleManualWeighmentEmail.mockReset();
});

test("a weighment sent again within a minute is a 409", async () => {
  vi.mocked(getAuthSession).mockResolvedValue({ user: sampleUser, factory: sampleFactory });
  vi.mocked(supabase.rpc).mockResolvedValueOnce({
    data: null,
    error: { code: "P0001", message: "Duplicate weighment" },
  } as never);

  const res = await postWeighment();

  expect(supabase.rpc).toHaveBeenCalledWith("create_manual_weighment", expect.anything());
  expect(res.status).toBe(409);
  expect(scheduleManualWeighmentEmail).not.toHaveBeenCalled();
  expect((await res.json()).error).toBe(
    "This weighment was already recorded a moment ago. Refresh the table to see it.",
  );
});

test("a recorded manual weighment schedules an email notification", async () => {
  vi.mocked(getAuthSession).mockResolvedValue({ user: sampleUser, factory: sampleFactory });
  vi.mocked(supabase.rpc).mockResolvedValueOnce({
    data: { weighment_id: 55, in_entry_id: 1, out_entry_id: 2 },
    error: null,
  } as never);

  const res = await postWeighment();

  expect(res.status).toBe(201);
  expect(scheduleManualWeighmentEmail).toHaveBeenCalledWith({
    factory: sampleFactory,
    weighmentId: 55,
  });
});
