import { describe, expect, it } from "vitest";
import {
  isPushEndpointAllowed,
  isPushRecipient,
  notificationHref,
  notificationSummary,
  type NotificationRow,
} from "./notifications";

const n: NotificationRow = {
  kind: "entry",
  source: "automatic",
  ref_id: 7,
  factory_id: 3,
  vehicle_number: "UP32 AB1234",
  weight: 1250,
  created_at: "2026-11-29T10:00:00Z",
};

describe("notification text", () => {
  it("links to the row's page filtered by id, like the bell", () => {
    expect(notificationHref(n)).toBe("/entries/automatic?id=7");
    expect(notificationHref({ ...n, kind: "weighment", source: "manual" })).toBe(
      "/weighments/manual?id=7",
    );
  });
  it("falls back to the list page for a row without a migration source", () => {
    expect(notificationHref({ ...n, source: "legacy" })).toBe("/entries");
    expect(notificationHref({ ...n, kind: "weighment", source: undefined })).toBe("/weighments");
  });
  it("summarises like the bell row, in kg unless a legacy row names its unit", () => {
    expect(notificationSummary(n)).toBe(`Entry · ${(1250).toLocaleString()} kg`);
    expect(notificationSummary({ ...n, kind: "weighment" })).toBe(
      `Weighment · net · ${(1250).toLocaleString()} kg`,
    );
    expect(notificationSummary({ ...n, unit: "q" })).toBe(`Entry · ${(1250).toLocaleString()} q`);
  });
});

describe("isPushRecipient (mirrors the bell + realtime policy)", () => {
  it.each(["admin", "manager", "operator"] as const)("%s of the same factory gets it", (role) => {
    expect(isPushRecipient({ role, factory_id: 3 }, n)).toBe(true);
  });
  it("staff of another factory get nothing", () => {
    expect(isPushRecipient({ role: "admin", factory_id: 4 }, n)).toBe(false);
  });
  it("base is not in NOTIFY_ROLES, even in the same factory", () => {
    expect(isPushRecipient({ role: "base", factory_id: 3 }, n)).toBe(false);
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
