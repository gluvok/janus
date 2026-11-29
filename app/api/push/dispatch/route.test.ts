import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import webpush from "web-push";
import { Role, Unit } from "@/lib/constants/enums";
import { notificationHref, notificationSummary, type NotificationRow } from "@/lib/notifications";
import { createMockQueryBuilder, createMockSupabase } from "@/tests/test-utils";

vi.mock("web-push", () => ({
  default: { setVapidDetails: vi.fn(), sendNotification: vi.fn() },
}));

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));
vi.mock("@/db", () => ({ supabase: { from: mockFrom } }));

import { POST } from "./route";

const SECRET = "s3cret";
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
// pg_net posts to_jsonb(n): Postgres numeric arrives as a string.
const wire = { ...n, weight: "1250.00" };

const sub = (endpoint: string, user: { id: number; role: Role; factory_id: number }) => ({
  endpoint,
  p256dh: "p",
  auth: "a",
  users: { ...user, deleted_at: null as string | null },
});
const operator = { id: 9, role: Role.OPERATOR, factory_id: 3 };

const send = (body: unknown, headers: Record<string, string> = { "x-push-secret": SECRET }) =>
  POST(
    new NextRequest("http://localhost/api/push/dispatch", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );

const sendNotification = vi.mocked(webpush.sendNotification);

function useSubscriptions(rows: unknown[], error: unknown = null) {
  const subs = createMockQueryBuilder({ data: rows, error });
  mockFrom.mockImplementation(createMockSupabase({ push_subscriptions: subs }).from);
  return subs;
}

describe("POST /api/push/dispatch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("PUSH_DISPATCH_SECRET", SECRET);
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "pub");
    vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
    vi.stubEnv("VAPID_SUBJECT", "mailto:ops@example.com");
    sendNotification.mockResolvedValue({ statusCode: 201, body: "", headers: {} });
  });

  it.each([
    ["a wrong secret", { "x-push-secret": "nope" }],
    ["a missing secret", {}],
  ])("returns 401 and sends nothing for %s", async (_label, headers) => {
    const subs = useSubscriptions([sub("https://fcm.googleapis.com/a", operator)]);

    const res = await send(wire, headers);

    expect(res.status).toBe(401);
    expect(subs.select).not.toHaveBeenCalled();
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("returns 500 when the secret env is unset", async () => {
    vi.stubEnv("PUSH_DISPATCH_SECRET", "");
    useSubscriptions([]);

    const res = await send(wire);

    expect(res.status).toBe(500);
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("returns 400 for an invalid body", async () => {
    useSubscriptions([sub("https://fcm.googleapis.com/a", operator)]);

    const res = await send({ ...wire, kind: "ticket" });

    expect(res.status).toBe(400);
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("sends one push per recipient with the notification text", async () => {
    const subs = useSubscriptions([sub("https://fcm.googleapis.com/a", operator)]);

    const res = await send(wire);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: 1, removed: 0 });
    expect(webpush.setVapidDetails).toHaveBeenCalledWith("mailto:ops@example.com", "pub", "priv");
    expect(subs.or).toHaveBeenCalledWith("factory_id.eq.3,id.eq.42", {
      referencedTable: "users",
    });
    expect(sendNotification).toHaveBeenCalledTimes(1);
    const [subscription, payload, options] = sendNotification.mock.calls[0];
    // A phone offline over a 2-day holiday must still get its alerts, and an idle one at once.
    expect(options).toEqual({ TTL: 7 * 24 * 60 * 60, urgency: "high" });
    expect(subscription).toEqual({
      endpoint: "https://fcm.googleapis.com/a",
      keys: { p256dh: "p", auth: "a" },
    });
    expect(JSON.parse(payload as string)).toEqual({
      title: "New entry",
      body: `UP32 AB1234 · ${notificationSummary(n)}`,
      url: notificationHref(n),
      tag: "entry",
      group: "entries",
    });
  });

  it("skips soft-deleted users, other factories' staff and other customers", async () => {
    const deleted = sub("https://fcm.googleapis.com/deleted", operator);
    deleted.users.deleted_at = "2026-11-01T00:00:00Z";
    useSubscriptions([
      deleted,
      sub("https://fcm.googleapis.com/other-factory", { ...operator, factory_id: 4 }),
      sub("https://fcm.googleapis.com/other-customer", { id: 43, role: Role.BASE, factory_id: 3 }),
      sub("https://fcm.googleapis.com/customer", { id: 42, role: Role.BASE, factory_id: 3 }),
    ]);

    const res = await send(wire);

    expect(await res.json()).toEqual({ sent: 1, removed: 0 });
    expect(sendNotification).toHaveBeenCalledTimes(1);
    expect(sendNotification.mock.calls[0][0].endpoint).toBe("https://fcm.googleapis.com/customer");
  });

  it("deletes a subscription the push service reports gone (410)", async () => {
    const subs = useSubscriptions([
      sub("https://fcm.googleapis.com/gone", operator),
      sub("https://fcm.googleapis.com/live", { ...operator, id: 10 }),
    ]);
    sendNotification.mockImplementation(async (s) => {
      if (s.endpoint.endsWith("/gone")) throw { statusCode: 410 };
      return { statusCode: 201, body: "", headers: {} };
    });

    const res = await send(wire);

    expect(await res.json()).toEqual({ sent: 1, removed: 1 });
    expect(subs.delete).toHaveBeenCalled();
    expect(subs.in).toHaveBeenCalledWith("endpoint", ["https://fcm.googleapis.com/gone"]);
  });

  it("logs, but keeps, a subscription whose push failed with a 500", async () => {
    const subs = useSubscriptions([sub("https://fcm.googleapis.com/a", operator)]);
    sendNotification.mockRejectedValue({ statusCode: 500 });

    const res = await send(wire);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: 0, removed: 0 });
    expect(subs.delete).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
  });

  it("returns 500 when the subscription query fails", async () => {
    useSubscriptions([], { message: "boom" });

    const res = await send(wire);

    expect(res.status).toBe(500);
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
