import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AUTOMATIC_ENTRY_SELECT_PROJECTION } from "../lib/schemas/entries/projections.ts";
import { formatIstDateTime } from "../lib/email/format.ts";
import {
  renderEntrySlipEmail,
  renderPlateCorrectionEmail,
  renderVoidSlipEmail,
  renderWeighmentSlipEmail,
} from "../lib/email/slip-template.ts";
import {
  sampleAutomaticEntry,
  sampleAutomaticWeighment,
  sampleFactory,
  sampleUser,
} from "./validation/fixtures.ts";

const resendSend = vi.hoisted(() => vi.fn());
const pendingAfter = vi.hoisted(() => [] as Array<() => Promise<unknown>>);
const maybeSingle = vi.hoisted(() => vi.fn());
const eq = vi.hoisted(() => vi.fn(() => ({ maybeSingle })));
const inIds = vi.hoisted(() => vi.fn());
const select = vi.hoisted(() => vi.fn(() => ({ eq, in: inIds })));
const from = vi.hoisted(() => vi.fn(() => ({ select })));

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: resendSend };
  },
}));
vi.mock("@/env", () => ({
  env: {
    RESEND_API_KEY: "re_test_key",
    RESEND_FROM_EMAIL: "alerts@mesto.example",
  },
}));
vi.mock("@/lib/supabase", () => ({ supabase: { from } }));
vi.mock("next/server", () => ({
  after: (cb: () => Promise<unknown>) => {
    pendingAfter.push(cb);
  },
}));

const { sendEmail } = await import("../lib/email/index.ts");
const { scheduleEntryCreatedEmail, schedulePlateCorrectionEmail, scheduleVoidEmail } =
  await import("../lib/email/notifications.ts");

beforeEach(() => {
  resendSend.mockReset();
  pendingAfter.length = 0;
  from.mockClear();
  select.mockClear();
  eq.mockClear();
  maybeSingle.mockReset();
  inIds.mockReset();
});
afterEach(() => vi.useRealTimers());

const message = { to: "ops@example.com", subject: "Test", html: "<p>Hi</p>", text: "Hi" };

test("sendEmail uses RESEND_FROM_EMAIL and throws when Resend returns an error", async () => {
  resendSend.mockResolvedValueOnce({ data: { id: "email_1" }, error: null });
  await sendEmail(message);
  expect(resendSend).toHaveBeenCalledWith(
    { from: "alerts@mesto.example", ...message },
    { idempotencyKey: expect.any(String) },
  );

  resendSend.mockResolvedValueOnce({
    data: null,
    error: { message: "Invalid domain", statusCode: 403 },
  });
  await expect(sendEmail(message)).rejects.toThrow("Resend failed to send email: Invalid domain");
  // Sending the same request again would not help, so it isn't.
  expect(resendSend).toHaveBeenCalledTimes(2);
});

const refusal = (statusCode: number) => ({ data: null, error: { message: "Busy", statusCode } });
const accepted = { data: { id: "email_1" }, error: null };

test("a busy or failing Resend is tried again, under one key so nothing is sent twice", async () => {
  vi.useFakeTimers();
  resendSend
    .mockResolvedValueOnce(refusal(429))
    .mockResolvedValueOnce(refusal(503))
    .mockResolvedValueOnce(accepted);

  const sending = sendEmail(message);
  await vi.runAllTimersAsync();
  await sending;

  const keys = resendSend.mock.calls.map(([, options]) => options.idempotencyKey);
  expect(keys).toHaveLength(3);
  expect(new Set(keys).size).toBe(1);

  resendSend.mockResolvedValueOnce(accepted);
  await sendEmail(message);
  expect(resendSend.mock.calls[3][1].idempotencyKey).not.toBe(keys[0]);
});

test("a connection that drops before Resend answers is tried again under the same key", async () => {
  vi.useFakeTimers();
  // What the SDK answers when fetch throws.
  const dropped = { name: "application_error", message: "Unable to fetch data", statusCode: null };
  resendSend.mockResolvedValueOnce({ data: null, error: dropped }).mockResolvedValueOnce(accepted);

  const sending = sendEmail(message);
  sending.catch(() => {});
  await vi.runAllTimersAsync();
  await sending;

  const keys = resendSend.mock.calls.map(([, options]) => options.idempotencyKey);
  expect(keys).toHaveLength(2);
  expect(keys[1]).toBe(keys[0]);
});

test("a Resend that stays busy is given up on within a few seconds", async () => {
  vi.useFakeTimers();
  resendSend.mockResolvedValue(refusal(429));
  const started = Date.now();

  const sending = expect(sendEmail(message)).rejects.toThrow("Resend failed to send email: Busy");
  await vi.runAllTimersAsync();
  await sending;

  expect(resendSend).toHaveBeenCalledTimes(3);
  expect(Date.now() - started).toBeLessThanOrEqual(5000);
});

test("formatIstDateTime converts UTC timestamps to IST", () => {
  expect(formatIstDateTime("2026-12-28T00:00:00.000Z")).toContain("5:30");
  expect(formatIstDateTime("2026-12-28T00:00:00.000Z")).toContain("IST");
});

test("renderEntrySlipEmail escapes HTML, filters unsafe photo URLs, and caps thumbnails at 6", () => {
  const images = [
    ...Array.from({ length: 8 }, (_, i) => `https://photos.example.com/p${i + 1}.jpg`),
    "javascript:alert(1)",
  ];
  const email = renderEntrySlipEmail({
    factoryName: "<Acme & Sons>",
    mode: "automatic",
    entry: {
      ...sampleAutomaticEntry,
      center_name: "North <Gate>",
      images,
    },
  });

  expect(email.html).toContain("&lt;Acme &amp; Sons&gt;");
  expect(email.html).toContain("North &lt;Gate&gt;");
  expect(email.html).toContain("fonts.googleapis.com");
  expect(email.html).toContain("Mesto Automations");
  expect(email.html).not.toContain("javascript:alert(1)");
  expect(email.html.match(/<img /g)).toHaveLength(6);
  expect(email.html).toContain("+2 more photos recorded.");
  expect(email.text).toContain("Entry #");
});

test("renderWeighmentSlipEmail, plate correction, and void emails render banners and linked slips", () => {
  const linked = renderWeighmentSlipEmail({
    factoryName: "Acme",
    mode: "manual",
    weighment: sampleAutomaticWeighment,
  });
  expect(linked.html).toContain("Gross weight");
  expect(linked.html).toContain("Net weight");
  expect(linked.html).toContain("#4a6741");

  const correction = renderPlateCorrectionEmail({
    factoryName: "Acme",
    target: "entries",
    record: sampleAutomaticEntry,
    oldPlate: "MH12AB1000",
    newPlate: "MH12AB1028",
    reason: "OCR <misread>",
    actor: sampleUser,
    linkedWeighments: [{ ...sampleAutomaticWeighment, id: 88 }],
  });
  expect(correction.subject).toContain("MH12AB1000 → MH12AB1028");
  expect(correction.html).toContain("OCR &lt;misread&gt;");
  expect(correction.html).toContain("#b45309");
  expect(correction.html).toContain("Linked Weighment Slip #88");

  const voided = renderVoidSlipEmail({
    factoryName: "Acme",
    target: "weighments",
    mode: "automatic",
    record: sampleAutomaticWeighment,
    reason: "Duplicate reading",
    actor: sampleUser,
  });
  expect(voided.subject).toContain("Voided");
  expect(voided.html).toContain("#9c4a2d");
  expect(voided.html).toContain("Record marked as void");
  expect(voided.text).toContain("Reason: Duplicate reading");
});

test("renderEntrySlipEmail includes paired weighment details and change history renders safely", () => {
  const pairedEmail = renderEntrySlipEmail({
    factoryName: "Acme",
    mode: "automatic",
    entry: {
      ...sampleAutomaticEntry,
      id: 101,
      weighment: { ...sampleAutomaticWeighment, id: 77, in_entry_id: 101, out_entry_id: 102 },
    },
  });
  expect(pairedEmail.html).toContain("Linked weighment");
  expect(pairedEmail.html).toContain("#77");
  expect(pairedEmail.html).toContain("Paired out entry");
  expect(pairedEmail.text).toContain("Linked weighment: #77");

  const splitCorrection = renderPlateCorrectionEmail({
    factoryName: "Acme",
    target: "entries",
    record: {
      ...sampleAutomaticEntry,
      changes: [
        {
          id: 9,
          entry_id: sampleAutomaticEntry.id,
          weighment_id: 40,
          new_weighment_id: 88,
          action: "split",
          entry_type: "in",
          old_vehicle_number: null,
          new_vehicle_number: null,
          reason: "Split <partner>",
          actor_id: sampleUser.id,
          actor_name: sampleUser.name,
          actor_username: sampleUser.username,
          actor_role: sampleUser.role,
          created_at: "2026-12-28T05:00:00.000Z",
        },
      ],
    },
    oldPlate: "MH12AB1000",
    newPlate: "MH12AB1028",
    reason: "OCR fix",
    actor: sampleUser,
  });
  expect(splitCorrection.html).toContain("Change history");
  expect(splitCorrection.html).toContain("Weighment: #40 → #88");
  expect(splitCorrection.html).toContain("Split &lt;partner&gt;");
  expect(splitCorrection.text).toContain("Weighment: #40 → #88");
});

test("scheduleEntryCreatedEmail sends Entry and Weighment slips sequentially from one view fetch", async () => {
  resendSend.mockResolvedValue({ data: { id: "email_ok" }, error: null });
  maybeSingle.mockResolvedValueOnce({
    data: {
      ...sampleAutomaticEntry,
      id: 101,
      weighment: { ...sampleAutomaticWeighment, id: 77, in_entry_id: 101, out_entry_id: 102 },
    },
    error: null,
  });

  scheduleEntryCreatedEmail({ factory: sampleFactory, mode: "automatic", entryId: 101 });
  expect(pendingAfter).toHaveLength(1);
  await pendingAfter[0]();

  expect(from).toHaveBeenCalledTimes(1);
  expect(from).toHaveBeenCalledWith("automatic_entries_view");
  expect(select).toHaveBeenCalledWith(AUTOMATIC_ENTRY_SELECT_PROJECTION);
  expect(resendSend).toHaveBeenCalledTimes(2);
  expect(resendSend.mock.calls[0][0].subject).toContain("Entry #101");
  expect(resendSend.mock.calls[1][0].subject).toContain("Weighment #77");
});

test("scheduleEntryCreatedEmail sends only Entry slip when no weighment is linked", async () => {
  resendSend.mockResolvedValue({ data: { id: "email_ok" }, error: null });
  maybeSingle.mockResolvedValueOnce({
    data: { ...sampleAutomaticEntry, id: 102, weighment: null },
    error: null,
  });

  scheduleEntryCreatedEmail({ factory: sampleFactory, mode: "automatic", entryId: 102 });
  await pendingAfter[0]();

  expect(from).toHaveBeenCalledTimes(1);
  expect(resendSend).toHaveBeenCalledTimes(1);
  expect(resendSend.mock.calls[0][0].subject).toContain("Entry #102");
});

test("a weighment slip email is dated by its out reading, not by when it was paired", () => {
  const { html } = renderWeighmentSlipEmail({
    factoryName: "Acme",
    mode: "automatic",
    weighment: {
      ...sampleAutomaticWeighment,
      in_time: "2026-12-14T03:00:00.000Z",
      out_time: "2026-12-14T05:00:00.000Z",
      created_at: "2027-01-01T05:00:00.000Z",
    },
  });
  expect(html).toContain(formatIstDateTime("2026-12-14T05:00:00.000Z"));
  expect(html).not.toContain(formatIstDateTime("2027-01-01T05:00:00.000Z"));
});

test("an entry slip that can't be sent is logged, and the weighment slip still goes out", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  resendSend
    .mockResolvedValueOnce({ data: null, error: { message: "Rejected", statusCode: 422 } })
    .mockResolvedValueOnce({ data: { id: "email_ok" }, error: null });
  maybeSingle.mockResolvedValueOnce({
    data: { ...sampleAutomaticEntry, id: 101, weighment: { ...sampleAutomaticWeighment, id: 77 } },
    error: null,
  });

  scheduleEntryCreatedEmail({ factory: sampleFactory, mode: "automatic", entryId: 101 });
  await pendingAfter[0]();

  expect(resendSend.mock.calls.map(([email]) => email.subject)).toEqual([
    expect.stringContaining("Entry #101"),
    expect.stringContaining("Weighment #77"),
  ]);
  expect(logged).toHaveBeenCalledTimes(1);
  logged.mockRestore();
});

const correctionChange = {
  id: 9,
  entry_id: 101,
  weighment_id: 77,
  new_weighment_id: null,
  action: "plate_correction" as const,
  entry_type: "in" as const,
  old_vehicle_number: "MH12AB1000",
  new_vehicle_number: "MH12AB1028",
  reason: "Camera misread",
  actor_id: sampleUser.id,
  actor_name: sampleUser.name,
  actor_username: sampleUser.username,
  actor_role: sampleUser.role,
  created_at: "2026-12-28T05:00:00.000Z",
};

test.each([
  {
    target: "entries" as const,
    record: { ...sampleAutomaticEntry, id: 101 },
    weighmentIds: [88],
    label: "Entry #101",
    title: "Entry slip",
    view: "automatic_entries_view",
  },
  {
    target: "weighments" as const,
    record: { ...sampleAutomaticWeighment, id: 77 },
    weighmentIds: undefined,
    label: "Weighment Slip #77",
    title: "Weighment slip",
    view: "automatic_weighments_view",
  },
])(
  "correcting a plate on $target emails its slip with the old and new plates",
  async ({ target, record, weighmentIds, label, title, view }) => {
    resendSend.mockResolvedValue({ data: { id: "email_ok" }, error: null });
    maybeSingle.mockResolvedValueOnce({
      data: { ...record, changes: [correctionChange] },
      error: null,
    });
    inIds.mockResolvedValueOnce({ data: [{ ...sampleAutomaticWeighment, id: 88 }], error: null });

    schedulePlateCorrectionEmail({
      factory: sampleFactory,
      target,
      id: record.id,
      newPlate: "MH12AB1028",
      reason: "Camera misread",
      actor: sampleUser,
      weighmentIds,
    });
    await pendingAfter[0]();

    expect(from).toHaveBeenCalledWith(view);
    expect(resendSend).toHaveBeenCalledTimes(1);
    const [email] = resendSend.mock.calls[0];
    expect(email.to).toBe(sampleFactory.email);
    expect(email.subject).toBe(`[Acme] Plate corrected · ${label} (MH12AB1000 → MH12AB1028)`);
    expect(email.html).toContain(title);
    expect(email.text).toContain("Reason: Camera misread");
    expect(email.html.includes("Linked Weighment Slip #88")).toBe(target === "entries");
  },
);

test.each([
  {
    target: "entries" as const,
    record: { ...sampleAutomaticEntry, id: 101 },
    label: "Entry #101",
    title: "Entry slip",
    view: "automatic_entries_view",
  },
  {
    target: "weighments" as const,
    record: { ...sampleAutomaticWeighment, id: 77 },
    label: "Weighment Slip #77",
    title: "Weighment slip",
    view: "automatic_weighments_view",
  },
])(
  "voiding $target emails its slip marked void",
  async ({ target, record, label, title, view }) => {
    resendSend.mockResolvedValue({ data: { id: "email_ok" }, error: null });
    maybeSingle.mockResolvedValueOnce({ data: record, error: null });

    scheduleVoidEmail({
      factory: sampleFactory,
      target,
      mode: "automatic",
      id: record.id,
      reason: "Duplicate reading",
      actor: sampleUser,
    });
    await pendingAfter[0]();

    expect(from).toHaveBeenCalledWith(view);
    expect(resendSend).toHaveBeenCalledTimes(1);
    const [email] = resendSend.mock.calls[0];
    expect(email.to).toBe(sampleFactory.email);
    expect(email.subject).toBe(`[Acme] Voided · ${label} (MH12AB1028)`);
    expect(email.html).toContain(title);
    expect(email.text).toContain("Reason: Duplicate reading");
  },
);

test("a record that is gone by the time its email is written sends nothing", async () => {
  maybeSingle.mockResolvedValue({ data: null, error: null });
  const change = { factory: sampleFactory, id: 5, reason: "Gone", actor: sampleUser };

  scheduleVoidEmail({ ...change, target: "weighments", mode: "manual" });
  schedulePlateCorrectionEmail({ ...change, target: "entries", newPlate: "MH12AB1028" });
  for (const work of pendingAfter) await work();

  expect(resendSend).not.toHaveBeenCalled();
});
