import { beforeEach, expect, test, vi } from "vitest";
import { AUTOMATIC_ENTRY_SELECT_PROJECTION } from "../lib/schemas/entries/projections.ts";
import {
  formatIstDateTime,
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
const select = vi.hoisted(() => vi.fn(() => ({ eq })));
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
const { scheduleEntryCreatedEmail } = await import("../lib/email/notifications.ts");

beforeEach(() => {
  resendSend.mockReset();
  pendingAfter.length = 0;
  from.mockClear();
  select.mockClear();
  eq.mockClear();
  maybeSingle.mockReset();
});

test("sendEmail uses RESEND_FROM_EMAIL and throws when Resend returns an error", async () => {
  resendSend.mockResolvedValueOnce({ data: { id: "email_1" }, error: null });
  const result = await sendEmail({
    to: "ops@example.com",
    subject: "Test",
    html: "<p>Hi</p>",
    text: "Hi",
  });
  expect(result).toEqual({ id: "email_1" });
  expect(resendSend).toHaveBeenCalledWith({
    from: "alerts@mesto.example",
    to: "ops@example.com",
    subject: "Test",
    html: "<p>Hi</p>",
    text: "Hi",
    replyTo: undefined,
  });

  resendSend.mockResolvedValueOnce({ data: null, error: { message: "Invalid domain" } });
  await expect(
    sendEmail({ to: "ops@example.com", subject: "Fail", html: "<p>x</p>" }),
  ).rejects.toThrow("Resend failed to send email: Invalid domain");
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
