import { describe, expect, it } from "vitest";
import { Role, Unit } from "@/lib/constants/enums";
import {
  isPushEndpointAllowed,
  isPushRecipient,
  notificationHref,
  notificationSummary,
  type NotificationRow,
} from "./notifications";

const n: NotificationRow = {
  kind: "entry",
  ref_id: 7,
  factory_id: 3,
  customer_user_id: 42,
  vehicle_number: "UP32 AB1234",
  weight: 1250,
  unit: Unit.KG,
  created_at: "2026-11-29T10:00:00Z",
};

describe("notification text", () => {
  it("links to the project page filtered by plate", () => {
    expect(notificationHref(n)).toBe("/projects/entries?search=UP32%20AB1234");
    expect(notificationHref({ ...n, kind: "weighment" })).toBe(
      "/projects/weighments?search=UP32%20AB1234",
    );
  });
  it("summarises like the bell row", () => {
    expect(notificationSummary(n)).toBe(`Entry · ${(1250).toLocaleString()} kg`);
    expect(notificationSummary({ ...n, kind: "weighment" })).toBe(
      `Weighment · net · ${(1250).toLocaleString()} kg`,
    );
  });
});

describe("isPushRecipient (mirrors the bell + realtime policy)", () => {
  it("factory staff of the same factory get it", () => {
    expect(isPushRecipient({ id: 1, role: Role.OPERATOR, factory_id: 3 }, n)).toBe(true);
    expect(isPushRecipient({ id: 1, role: Role.ADMIN, factory_id: 4 }, n)).toBe(false);
  });
  it("a customer gets only their own", () => {
    expect(isPushRecipient({ id: 42, role: Role.BASE, factory_id: 3 }, n)).toBe(true);
    expect(isPushRecipient({ id: 43, role: Role.BASE, factory_id: 3 }, n)).toBe(false);
  });
  it("roles without read on the kind's page get nothing", () => {
    expect(isPushRecipient({ id: 1, role: Role.HARDWARE, factory_id: 3 }, n)).toBe(false);
  });
});

describe("isPushEndpointAllowed (SSRF guard: we POST to this URL)", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://web.push.apple.com/QGx",
    "https://updates.push.services.mozilla.com/wpush/v2/x",
    "https://wns2-par02p.notify.windows.com/w/?token=x",
  ])("allows %s", (u) => expect(isPushEndpointAllowed(u)).toBe(true));
  it.each([
    "http://fcm.googleapis.com/x",
    "https://169.254.169.254/latest",
    "https://evilgoogleapis.com/x",
    "https://fcm.googleapis.com.evil.com/x",
    "https://storage.googleapis.com/some-bucket/x",
    "https://localhost/x",
    "not a url",
  ])("rejects %s", (u) => expect(isPushEndpointAllowed(u)).toBe(false));
});
