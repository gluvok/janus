import { describe, expect, it, vi, beforeEach } from "vitest";
import webpush from "web-push";
import { notificationSummary, type NotificationRow } from "@/lib/notifications";
import type { UserRole } from "@/app/users/types";

vi.mock("web-push", () => ({
  default: { setVapidDetails: vi.fn(), sendNotification: vi.fn() },
}));

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { from: mockFrom } }));

import { POST } from "./route";

const SECRET = "s3cret";
const n: NotificationRow = {
  kind: "entry",
  source: "automatic",
  ref_id: 7,
  factory_id: 3,
  vehicle_number: "UP32 AB1234",
  weight: 1250,
  created_at: "2026-11-29T10:00:00Z",
};
// pg_net posts to_jsonb(n): Postgres numeric can arrive as a string.
const wire = { ...n, weight: "1250.00" };
// The same database still runs the old schema's trigger: its rows carry customer_user_id and unit.
const legacyWire = { ...wire, source: "legacy", customer_user_id: 42, unit: "q" };

const sub = (endpoint: string, user: { role: UserRole; factory_id: number }) => ({
  endpoint,
  p256dh: "p",
  auth: "a",
  users: { id: 9, ...user, deleted_at: null as string | null },
});
const operator = { role: "operator" as const, factory_id: 3 };

const send = (body: unknown, headers: Record<string, string> = { "x-push-secret": SECRET }) =>
  POST(
    new Request("http://localhost/api/push/dispatch", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );

const sendNotification = vi.mocked(webpush.sendNotification);

/** Stand-in for supabase queries on `push_subscriptions`; `eq` and `in` end the chain, as in the code. */
function useSubscriptions(rows: unknown[], error: unknown = null) {
  const q = {
    select: vi.fn(() => q),
    delete: vi.fn(() => q),
    eq: vi.fn(() => Promise.resolve({ data: rows, error })),
    in: vi.fn(() => Promise.resolve({ data: null, error: null })),
  };
  mockFrom.mockReturnValue(q);
  return q;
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
    const q = useSubscriptions([sub("https://fcm.googleapis.com/a", operator)]);

    const res = await send(wire, headers);

    expect(res.status).toBe(401);
    expect(q.select).not.toHaveBeenCalled();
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
    const q = useSubscriptions([sub("https://fcm.googleapis.com/a", operator)]);

    const res = await send(wire);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: 1, removed: 0 });
    expect(webpush.setVapidDetails).toHaveBeenCalledWith("mailto:ops@example.com", "pub", "priv");
    expect(q.select).toHaveBeenCalledWith(
      "endpoint, p256dh, auth, users!inner(role, factory_id, deleted_at)",
    );
    expect(q.eq).toHaveBeenCalledWith("users.factory_id", 3);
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
      url: "/entries/automatic?id=7",
      tag: "entry",
      group: "entries",
    });
  });

  it("labels a weighment and opens its own page", async () => {
    useSubscriptions([sub("https://fcm.googleapis.com/a", operator)]);

    await send({ ...wire, kind: "weighment", source: "manual" });

    const payload = JSON.parse(sendNotification.mock.calls[0][1] as string);
    expect(payload).toMatchObject({
      title: "New weighment",
      url: "/weighments/manual?id=7",
      tag: "weighment",
      group: "weighments",
    });
  });

  it("accepts an old-schema row, opening the list in its unit and ignoring the customer", async () => {
    useSubscriptions([
      sub("https://fcm.googleapis.com/staff", operator),
      // The old schema also pushed to the customer; here only NOTIFY_ROLES of the factory count.
      sub("https://fcm.googleapis.com/customer", { role: "base", factory_id: 3 }),
    ]);

    const res = await send(legacyWire);

    expect(await res.json()).toEqual({ sent: 1, removed: 0 });
    expect(sendNotification.mock.calls[0][0].endpoint).toBe("https://fcm.googleapis.com/staff");
    expect(JSON.parse(sendNotification.mock.calls[0][1] as string)).toMatchObject({
      body: `UP32 AB1234 · Entry · ${(1250).toLocaleString()} q`,
      url: "/entries",
    });
  });

  it("skips soft-deleted users, other factories' staff and base users", async () => {
    const deleted = sub("https://fcm.googleapis.com/deleted", operator);
    deleted.users.deleted_at = "2026-11-01T00:00:00Z";
    useSubscriptions([
      deleted,
      sub("https://fcm.googleapis.com/other-factory", { ...operator, factory_id: 4 }),
      sub("https://fcm.googleapis.com/base", { role: "base", factory_id: 3 }),
      sub("https://fcm.googleapis.com/manager", { role: "manager", factory_id: 3 }),
    ]);

    const res = await send(wire);

    expect(await res.json()).toEqual({ sent: 1, removed: 0 });
    expect(sendNotification).toHaveBeenCalledTimes(1);
    expect(sendNotification.mock.calls[0][0].endpoint).toBe("https://fcm.googleapis.com/manager");
  });

  it("deletes a subscription the push service reports gone (410)", async () => {
    const q = useSubscriptions([
      sub("https://fcm.googleapis.com/gone", operator),
      sub("https://fcm.googleapis.com/live", operator),
    ]);
    sendNotification.mockImplementation(async (s) => {
      if (s.endpoint.endsWith("/gone")) throw { statusCode: 410 };
      return { statusCode: 201, body: "", headers: {} };
    });

    const res = await send(wire);

    expect(await res.json()).toEqual({ sent: 1, removed: 1 });
    expect(q.delete).toHaveBeenCalled();
    expect(q.in).toHaveBeenCalledWith("endpoint", ["https://fcm.googleapis.com/gone"]);
  });

  it("logs, but keeps, a subscription whose push failed with a 500", async () => {
    const q = useSubscriptions([sub("https://fcm.googleapis.com/a", operator)]);
    sendNotification.mockRejectedValue({ statusCode: 500 });

    const res = await send(wire);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: 0, removed: 0 });
    expect(q.delete).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
  });

  it("returns 500 when the subscription query fails", async () => {
    useSubscriptions([], { message: "boom" });

    const res = await send(wire);

    expect(res.status).toBe(500);
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
