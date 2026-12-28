import { beforeEach, expect, test, vi } from "vitest";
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
  sampleUser,
} from "./validation/fixtures.ts";

const resendSend = vi.hoisted(() => vi.fn());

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

const { sendEmail } = await import("../lib/email/index.ts");

beforeEach(() => {
  resendSend.mockReset();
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
