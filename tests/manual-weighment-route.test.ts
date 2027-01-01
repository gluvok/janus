import { DeleteObjectsCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { beforeEach, expect, test, vi } from "vitest";
import { getAuthSession } from "../lib/auth/index.ts";
import { supabase } from "../lib/supabase.ts";
import { freshIp } from "./helpers/requests.ts";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

const send = vi.hoisted(() => vi.fn());
const scheduleManualWeighmentEmail = vi.hoisted(() => vi.fn());
const scheduleEntryCreatedEmail = vi.hoisted(() => vi.fn());
const afterTasks = vi.hoisted(() => [] as Array<() => unknown>);

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (fn: () => unknown) => {
    afterTasks.push(fn);
  },
}));

vi.mock("@/lib/supabase", () => ({ supabase: { rpc: vi.fn() } }));
vi.mock("@/lib/email/notifications", () => ({
  scheduleManualWeighmentEmail,
  scheduleEntryCreatedEmail,
}));
vi.mock("@/lib/api/r2", () => ({
  r2: { send },
  R2_BUCKET: "mesto-photos",
  R2_PUBLIC_URL: "https://photos.example.com",
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/auth/index.ts")>()),
  getAuthSession: vi.fn(),
}));

const { POST } = await import("../app/api/weighments/manual/route.ts");
const { POST: postManualEntry } = await import("../app/api/entries/manual/route.ts");

const KEY = "4c1f6f0e-3f0a-4c52-9a57-0d2f6c1b8e11";

function postForm(
  route: typeof POST,
  fields: Record<string, string>,
  photoFields: readonly string[],
) {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  for (const field of photoFields) {
    body.append(field, new File([jpeg], `${field}.jpg`, { type: "image/jpeg" }));
  }
  return route(
    new Request("http://mesto.example/api/manual", {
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

const postWeighment = (fields: Record<string, string> = {}) =>
  postForm(
    POST,
    {
      vehicle_number: "OD02AB1234",
      in_center_id: "3",
      out_center_id: "4",
      in_weight: "18450",
      out_weight: "7210",
      ...fields,
    },
    ["in_images", "out_images"],
  );
const postEntry = (fields: Record<string, string> = {}) =>
  postForm(
    postManualEntry,
    { vehicle_number: "OD02AB1234", center_id: "3", weight: "18450", ...fields },
    ["images"],
  );

const sent = () => send.mock.calls.map(([command]) => command);
const uploadedKeys = () =>
  sent()
    .filter((command) => command instanceof PutObjectCommand)
    .map((command) => command.input.Key);
const deletedKeys = () =>
  sent()
    .filter((command) => command instanceof DeleteObjectsCommand)
    .flatMap((command) => command.input.Delete?.Objects?.map((object) => object.Key));

beforeEach(() => {
  afterTasks.length = 0;
  send.mockReset().mockResolvedValue({});
  scheduleManualWeighmentEmail.mockReset();
  scheduleEntryCreatedEmail.mockReset();
  vi.mocked(supabase.rpc).mockReset();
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
    data: { weighment_id: 55, in_entry_id: 1, out_entry_id: 2, created: true },
    error: null,
  } as never);

  const res = await postWeighment();

  expect(res.status).toBe(201);
  expect(scheduleManualWeighmentEmail).toHaveBeenCalledWith({
    factory: sampleFactory,
    weighmentId: 55,
  });
});

const MANUAL_FORMS = [
  {
    name: "entry",
    post: postEntry,
    fn: "create_manual_entry",
    result: { entry_id: 901, type: "in", weighment_id: null },
    email: scheduleEntryCreatedEmail,
  },
  {
    name: "weighment",
    post: postWeighment,
    fn: "create_manual_weighment",
    result: { weighment_id: 55, in_entry_id: 1, out_entry_id: 2 },
    email: scheduleManualWeighmentEmail,
  },
] as const;

let userId = 100;

/** Signs in a new user, so the per-user limiters never trip across tests. */
const answer = (result: {
  data?: unknown;
  error?: { code: string; message: string; details?: string };
}) => {
  vi.mocked(getAuthSession).mockResolvedValue({
    user: { ...sampleUser, id: ++userId },
    factory: sampleFactory,
  });
  vi.mocked(supabase.rpc).mockResolvedValueOnce({ data: null, error: null, ...result } as never);
};

test.each(MANUAL_FORMS)(
  "a manual $name sent again with its key answers with the saved record and drops the new photos",
  async ({ post, fn, result, email }) => {
    answer({ data: { ...result, created: false } });

    const res = await post({ idempotency_key: KEY });
    for (const task of afterTasks) await task();

    expect(supabase.rpc).toHaveBeenCalledWith(
      fn,
      expect.objectContaining({ p_idempotency_key: KEY }),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).data).toMatchObject({ ...result, created: false });
    expect(email).not.toHaveBeenCalled();
    expect(uploadedKeys().length).toBeGreaterThan(0);
    expect(deletedKeys()).toEqual(uploadedKeys());
  },
);

test.each(MANUAL_FORMS)(
  "a manual $name whose key was used for other values is a 409 that names the saved record",
  async ({ name, post, email }) => {
    answer({ error: { code: "P0001", message: "Idempotency key conflict", details: "41" } });

    const res = await post({ idempotency_key: KEY });

    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(
      new RegExp(`^${name} #41 was already saved with the earlier values. Have it voided`, "i"),
    );
    expect(email).not.toHaveBeenCalled();
  },
);

test.each(MANUAL_FORMS)(
  "a manual $name may leave the key out, but not send one that isn't a UUID",
  async ({ post, fn, result }) => {
    answer({ data: { ...result, created: true } });
    expect((await post()).status).toBe(201);
    expect(supabase.rpc).toHaveBeenCalledWith(
      fn,
      expect.objectContaining({ p_idempotency_key: null }),
    );
    expect(deletedKeys()).toEqual([]);

    expect((await post({ idempotency_key: "not-a-key" })).status).toBe(400);
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
  },
);

test("a weighment for a vehicle with an open entry is a 409 that names it, and drops the photos", async () => {
  answer({ data: { open_entry_id: 52 } });

  const res = await postWeighment({ idempotency_key: KEY });
  for (const task of afterTasks) await task();

  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({
    error: expect.stringMatching(/^Entry #52 is still unpaired\./),
    open_entry_id: 52,
  });
  expect(scheduleManualWeighmentEmail).not.toHaveBeenCalled();
  expect(uploadedKeys().length).toBe(2);
  expect(deletedKeys()).toEqual(uploadedKeys());
});

test("the open entry staff chose to keep reaches the database, and must be an entry number", async () => {
  answer({ data: { weighment_id: 55, in_entry_id: 1, out_entry_id: 2, created: true } });
  expect((await postWeighment({ kept_open_entry_id: "52" })).status).toBe(201);
  expect(supabase.rpc).toHaveBeenCalledWith(
    "create_manual_weighment",
    expect.objectContaining({ p_kept_open_entry_id: 52 }),
  );

  for (const kept of ["", "0", "abc", "1.5"]) {
    expect((await postWeighment({ kept_open_entry_id: kept })).status).toBe(400);
  }
  expect(supabase.rpc).toHaveBeenCalledTimes(1);
});
