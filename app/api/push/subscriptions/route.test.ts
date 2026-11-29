import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { Role } from "@/lib/constants/enums";
import { createMockQueryBuilder, createMockSupabase, createMockUser } from "@/tests/test-utils";

vi.mock("@/db/helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db/helpers")>();
  return { ...actual, withAuth: <T>(h: T) => h };
});

import { POST, DELETE } from "./route";

type RawHandler = (req: NextRequest, user: unknown, db: unknown) => Promise<Response>;
const post = POST as unknown as RawHandler;
const del = DELETE as unknown as RawHandler;

const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc";
const KEYS = { p256dh: "p", auth: "a" };
const req = (method: "POST" | "DELETE", body: unknown) =>
  new NextRequest("http://localhost/api/push/subscriptions", {
    method,
    body: JSON.stringify(body),
  });

describe("/api/push/subscriptions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  describe("POST", () => {
    it("upserts the caller's subscription keyed by endpoint and returns 201", async () => {
      const subs = createMockQueryBuilder();
      const res = await post(
        req("POST", { endpoint: ENDPOINT, keys: KEYS }),
        createMockUser({ sub: "5" }),
        createMockSupabase({ push_subscriptions: subs }),
      );

      expect(res.status).toBe(201);
      expect(subs.upsert).toHaveBeenCalledWith(
        { endpoint: ENDPOINT, user_id: 5, p256dh: "p", auth: "a" },
        { onConflict: "endpoint" },
      );
    });

    it("rejects an endpoint that is not a known push service", async () => {
      const subs = createMockQueryBuilder();
      const res = await post(
        req("POST", { endpoint: "https://169.254.169.254/x", keys: KEYS }),
        createMockUser(),
        createMockSupabase({ push_subscriptions: subs }),
      );

      expect(res.status).toBe(400);
      expect(subs.upsert).not.toHaveBeenCalled();
    });

    it("rejects a subscription without keys.auth", async () => {
      const subs = createMockQueryBuilder();
      const res = await post(
        req("POST", { endpoint: ENDPOINT, keys: { p256dh: "p" } }),
        createMockUser(),
        createMockSupabase({ push_subscriptions: subs }),
      );

      expect(res.status).toBe(400);
      expect(subs.upsert).not.toHaveBeenCalled();
    });

    it("rejects a role that cannot read entries or weighments", async () => {
      const subs = createMockQueryBuilder();
      const res = await post(
        req("POST", { endpoint: ENDPOINT, keys: KEYS }),
        createMockUser({ role: Role.HARDWARE }),
        createMockSupabase({ push_subscriptions: subs }),
      );

      expect(res.status).toBe(403);
      expect(subs.upsert).not.toHaveBeenCalled();
    });

    it("returns 500 when the upsert fails", async () => {
      const subs = createMockQueryBuilder({ error: { message: "boom" } });
      const res = await post(
        req("POST", { endpoint: ENDPOINT, keys: KEYS }),
        createMockUser(),
        createMockSupabase({ push_subscriptions: subs }),
      );

      expect(res.status).toBe(500);
    });
  });

  describe("DELETE", () => {
    it("deletes only the caller's row for that endpoint", async () => {
      const subs = createMockQueryBuilder();
      const res = await del(
        req("DELETE", { endpoint: ENDPOINT }),
        createMockUser({ sub: "5" }),
        createMockSupabase({ push_subscriptions: subs }),
      );

      expect(res.status).toBe(200);
      expect(subs.delete).toHaveBeenCalled();
      expect(subs.eq).toHaveBeenCalledWith("endpoint", ENDPOINT);
      expect(subs.eq).toHaveBeenCalledWith("user_id", 5);
    });

    it("rejects a request without an endpoint", async () => {
      const subs = createMockQueryBuilder();
      const res = await del(
        req("DELETE", {}),
        createMockUser(),
        createMockSupabase({ push_subscriptions: subs }),
      );

      expect(res.status).toBe(400);
      expect(subs.delete).not.toHaveBeenCalled();
    });
  });
});
