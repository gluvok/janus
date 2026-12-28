import { beforeEach, expect, test, vi } from "vitest";
import { DeleteObjectsCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { supabase } from "../lib/supabase.ts";
import { freshIp } from "./helpers/requests.ts";

const send = vi.hoisted(() => vi.fn());
const scheduleEntryCreatedEmail = vi.hoisted(() => vi.fn());
const afterTasks = vi.hoisted(() => [] as Array<() => unknown>);

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (fn: () => unknown) => {
    afterTasks.push(fn);
  },
}));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc: vi.fn() } }));
vi.mock("@/lib/email/notifications", () => ({ scheduleEntryCreatedEmail }));
vi.mock("@/lib/api/r2", () => ({
  r2: { send },
  R2_BUCKET: "mesto-photos",
  R2_PUBLIC_URL: "https://photos.example.com",
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/auth/index.ts")>()),
  authenticateCenter: async () => ({ id: 3, factory_id: 7 }),
}));

const { POST } = await import("../app/api/entries/automatic/route.ts");

const KEY = "01936f8e-7b2a-7c3d-8e4f-5a6b7c8d9e0f";

function postEntry(headers: Record<string, string>) {
  const body = new FormData();
  body.set("vehicle_number", "OD02AB1234");
  body.set("weight", "18450");
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  body.append("images", new File([jpeg], "in.jpg", { type: "image/jpeg" }));
  return POST(
    new Request("http://mesto.example/api/entries/automatic", {
      method: "POST",
      headers: { "x-forwarded-for": freshIp(), ...headers },
      body,
    }),
  );
}

const answer = (created: boolean) =>
  vi.mocked(supabase.rpc).mockImplementation((fn) => {
    if (fn === "automatic_entry_replay") {
      return Promise.resolve({
        data: created ? null : { entry_id: 901, type: "in", weighment_id: null, created: false },
        error: null,
      }) as never;
    }
    return Promise.resolve({
      data: { entry_id: 901, type: "in", weighment_id: null, created },
      error: null,
    }) as never;
  });

const sent = () => send.mock.calls.map(([command]) => command);
const uploads = () => sent().filter((command) => command instanceof PutObjectCommand);
const deletes = () => sent().filter((command) => command instanceof DeleteObjectsCommand);

beforeEach(() => {
  afterTasks.length = 0;
  send.mockReset().mockResolvedValue({});
  scheduleEntryCreatedEmail.mockReset();
  vi.mocked(supabase.rpc).mockReset();
});

test("a new reading is saved for the device's own center and keeps its photo", async () => {
  answer(true);

  const res = await postEntry({ "idempotency-key": KEY });

  expect(res.status).toBe(201);
  expect(supabase.rpc).toHaveBeenCalledWith(
    "create_automatic_entry",
    expect.objectContaining({
      p_center_id: 3,
      p_idempotency_key: KEY,
      p_images: [`https://photos.example.com/${uploads()[0].input.Key}`],
    }),
  );
  expect(deletes()).toHaveLength(0);
  expect(scheduleEntryCreatedEmail).toHaveBeenCalledWith({
    factoryId: 7,
    mode: "automatic",
    entryId: 901,
  });
});

test("a replayed reading returns 200 without uploading or deleting photos", async () => {
  answer(false);

  const res = await postEntry({ "idempotency-key": KEY });

  expect(res.status).toBe(200);
  expect(uploads()).toHaveLength(0);
  expect(deletes()).toHaveLength(0);
  expect(scheduleEntryCreatedEmail).not.toHaveBeenCalled();
  expect(supabase.rpc).toHaveBeenCalledTimes(1);
  expect(supabase.rpc).toHaveBeenCalledWith("automatic_entry_replay", {
    p_idempotency_key: KEY,
    p_center_id: 3,
  });
});

test("a concurrent replay removes only the photo it uploaded again", async () => {
  vi.mocked(supabase.rpc).mockImplementation(
    (fn) =>
      Promise.resolve({
        data:
          fn === "automatic_entry_replay"
            ? null
            : { entry_id: 901, type: "in", weighment_id: null, created: false },
        error: null,
      }) as never,
  );

  const res = await postEntry({ "idempotency-key": KEY });
  for (const task of afterTasks) await task();

  expect(res.status).toBe(200);
  expect(scheduleEntryCreatedEmail).not.toHaveBeenCalled();
  expect(deletes()).toHaveLength(1);
  expect(deletes()[0].input.Delete?.Objects).toEqual([{ Key: uploads()[0].input.Key }]);
});

test("a reading without an Idempotency-Key is refused before anything is stored", async () => {
  const res = await postEntry({});

  expect(res.status).toBe(400);
  expect(send).not.toHaveBeenCalled();
  expect(supabase.rpc).not.toHaveBeenCalled();
});
