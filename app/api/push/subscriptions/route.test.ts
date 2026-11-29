import { describe, expect, it, vi, beforeEach } from "vitest";
import { SESSION_HEADER_KEYS } from "@/lib/security";

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { from: mockFrom } }));

import { POST, DELETE } from "./route";

const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc";
const KEYS = { p256dh: "p", auth: "a" };

/** What proxy.ts injects for a logged-in user; the route reads identity from these. */
function session(role: string, id = 5) {
  const values: Record<(typeof SESSION_HEADER_KEYS)[number], string> = {
    "x-user-id": String(id),
    "x-factory-id": "1",
    "x-user-role": role,
    "x-user-name": "Op",
    "x-user-username": "op",
    "x-user-created-at": "2026-01-01T00:00:00Z",
    "x-user-updated-at": "2026-01-01T00:00:00Z",
    "x-factory-name": "Mill",
    "x-factory-receipt-images": "2",
    "x-factory-created-at": "2026-01-01T00:00:00Z",
    "x-factory-updated-at": "2026-01-01T00:00:00Z",
  };
  return values;
}

const call = (
  handler: typeof POST | typeof DELETE,
  body: unknown,
  headers: Record<string, string> | null = session("operator"),
  method = "POST",
) =>
  handler(
    new Request("http://localhost/api/push/subscriptions", {
      method,
      headers: headers ?? {},
      body: JSON.stringify(body),
    }),
  );

/** Stand-in for supabase queries on `push_subscriptions`; `upsert` and the last `eq` end the chain. */
function useSubscriptions(error: unknown = null) {
  const done = () => Promise.resolve({ data: null, error });
  const eq = vi.fn();
  eq.mockImplementation(() => Object.assign(done(), { eq }));
  const q = { upsert: vi.fn(done), delete: vi.fn(() => ({ eq })), eq };
  mockFrom.mockReturnValue(q);
  return q;
}

describe("/api/push/subscriptions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  describe("POST", () => {
    it("upserts the caller's subscription keyed by endpoint and returns 201", async () => {
      const q = useSubscriptions();

      const res = await call(POST, { endpoint: ENDPOINT, keys: KEYS }, session("operator", 5));

      expect(res.status).toBe(201);
      expect(mockFrom).toHaveBeenCalledWith("push_subscriptions");
      expect(q.upsert).toHaveBeenCalledWith(
        { endpoint: ENDPOINT, user_id: 5, p256dh: "p", auth: "a" },
        { onConflict: "endpoint" },
      );
    });

    it("rejects an endpoint that is not a known push service", async () => {
      const q = useSubscriptions();

      const res = await call(POST, { endpoint: "https://169.254.169.254/x", keys: KEYS });

      expect(res.status).toBe(400);
      expect(q.upsert).not.toHaveBeenCalled();
    });

    it("rejects a subscription without keys.auth", async () => {
      const q = useSubscriptions();

      const res = await call(POST, { endpoint: ENDPOINT, keys: { p256dh: "p" } });

      expect(res.status).toBe(400);
      expect(q.upsert).not.toHaveBeenCalled();
    });

    it("rejects a role outside NOTIFY_ROLES", async () => {
      const q = useSubscriptions();

      const res = await call(POST, { endpoint: ENDPOINT, keys: KEYS }, session("base"));

      expect(res.status).toBe(403);
      expect(q.upsert).not.toHaveBeenCalled();
    });

    it("rejects a request without a session", async () => {
      const q = useSubscriptions();

      const res = await call(POST, { endpoint: ENDPOINT, keys: KEYS }, null);

      expect(res.status).toBe(401);
      expect(q.upsert).not.toHaveBeenCalled();
    });

    it("returns 500 when the upsert fails", async () => {
      useSubscriptions({ message: "boom" });

      const res = await call(POST, { endpoint: ENDPOINT, keys: KEYS });

      expect(res.status).toBe(500);
    });
  });

  describe("DELETE", () => {
    it("deletes only the caller's row for that endpoint", async () => {
      const q = useSubscriptions();

      const res = await call(DELETE, { endpoint: ENDPOINT }, session("operator", 5), "DELETE");

      expect(res.status).toBe(200);
      expect(q.delete).toHaveBeenCalled();
      expect(q.eq).toHaveBeenCalledWith("endpoint", ENDPOINT);
      expect(q.eq).toHaveBeenCalledWith("user_id", 5);
    });

    it("lets a user whose role no longer gets alerts still drop their own device", async () => {
      useSubscriptions();

      const res = await call(DELETE, { endpoint: ENDPOINT }, session("base"), "DELETE");

      expect(res.status).toBe(200);
    });

    it("rejects a request without an endpoint", async () => {
      const q = useSubscriptions();

      const res = await call(DELETE, {}, session("operator"), "DELETE");

      expect(res.status).toBe(400);
      expect(q.delete).not.toHaveBeenCalled();
    });
  });
});
