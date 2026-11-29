import { describe, expect, it, vi, beforeEach } from "vitest";
import webpush from "web-push";
import { createMockQueryBuilder, createMockSupabase } from "@/tests/test-utils";

vi.mock("web-push", () => ({
  default: { setVapidDetails: vi.fn(), sendNotification: vi.fn() },
}));

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));
vi.mock("@/db", () => ({ supabase: { from: mockFrom } }));

import { revokeUserPush, sendPush, SIGNED_OUT_PUSH, type PushPayload } from "./push-server";

type Client = Parameters<typeof revokeUserPush>[1];

const sendNotification = vi.mocked(webpush.sendNotification);
const payload: PushPayload = {
  title: "New entry",
  body: "UP32",
  url: "/projects/entries",
  tag: "entry",
};
const sub = (endpoint: string) => ({ endpoint, p256dh: "p", auth: "a" });

function useSubscriptions(rows: unknown[] = [], error: unknown = null) {
  const subs = createMockQueryBuilder({ data: rows, error });
  const client = createMockSupabase({ push_subscriptions: subs });
  mockFrom.mockImplementation(client.from);
  return { subs, client: client as unknown as Client };
}

describe("lib/push-server", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "pub");
    vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
    vi.stubEnv("VAPID_SUBJECT", "mailto:ops@example.com");
    sendNotification.mockResolvedValue({ statusCode: 201, body: "", headers: {} });
  });

  describe("sendPush", () => {
    it("sends each subscription the payload as a high-urgency push held for 7 days", async () => {
      useSubscriptions();

      const res = await sendPush(
        [sub("https://fcm.googleapis.com/a"), sub("https://fcm.googleapis.com/b")],
        payload,
      );

      expect(res).toEqual({ sent: 2, removed: 0 });
      expect(webpush.setVapidDetails).toHaveBeenCalledWith("mailto:ops@example.com", "pub", "priv");
      expect(sendNotification).toHaveBeenCalledTimes(2);
      const [subscription, body, options] = sendNotification.mock.calls[0];
      expect(subscription).toEqual({
        endpoint: "https://fcm.googleapis.com/a",
        keys: { p256dh: "p", auth: "a" },
      });
      expect(JSON.parse(body as string)).toEqual(payload);
      // Doze on idle Android holds "normal" pushes until its next maintenance window.
      expect(options).toEqual({ TTL: 7 * 24 * 60 * 60, urgency: "high" });
    });

    it("deletes a subscription the push service reports gone (410) and counts it", async () => {
      const { subs } = useSubscriptions();
      sendNotification.mockImplementation(async (s) => {
        if (s.endpoint.endsWith("/gone")) throw { statusCode: 410 };
        return { statusCode: 201, body: "", headers: {} };
      });

      const res = await sendPush(
        [sub("https://fcm.googleapis.com/gone"), sub("https://fcm.googleapis.com/live")],
        payload,
      );

      expect(res).toEqual({ sent: 1, removed: 1 });
      expect(subs.delete).toHaveBeenCalled();
      expect(subs.in).toHaveBeenCalledWith("endpoint", ["https://fcm.googleapis.com/gone"]);
    });

    it.each(["NEXT_PUBLIC_VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"])(
      "throws when %s is unset",
      async (name) => {
        vi.stubEnv(name, "");

        await expect(sendPush([sub("https://fcm.googleapis.com/a")], payload)).rejects.toThrow();
        expect(sendNotification).not.toHaveBeenCalled();
      },
    );
  });

  describe("revokeUserPush", () => {
    it("pushes the notice to that user's devices, then deletes their subscriptions", async () => {
      const { subs, client } = useSubscriptions([sub("https://fcm.googleapis.com/a")]);

      await revokeUserPush(42, client, SIGNED_OUT_PUSH);

      expect(subs.select).toHaveBeenCalledWith("endpoint, p256dh, auth");
      expect(subs.eq).toHaveBeenNthCalledWith(1, "user_id", 42);
      expect(JSON.parse(sendNotification.mock.calls[0][1] as string)).toEqual(SIGNED_OUT_PUSH);
      expect(subs.eq).toHaveBeenLastCalledWith("user_id", 42);
      expect(sendNotification.mock.invocationCallOrder[0]).toBeLessThan(
        subs.delete.mock.invocationCallOrder[0],
      );
    });

    it("deletes without sending when there is no notice", async () => {
      const { subs, client } = useSubscriptions([sub("https://fcm.googleapis.com/a")]);

      await revokeUserPush(42, client);

      expect(sendNotification).not.toHaveBeenCalled();
      expect(subs.select).not.toHaveBeenCalled();
      expect(subs.delete).toHaveBeenCalled();
      expect(subs.eq).toHaveBeenCalledWith("user_id", 42);
    });

    it("still deletes, and doesn't throw, when the notice can't be sent", async () => {
      vi.stubEnv("VAPID_PRIVATE_KEY", "");
      const { subs, client } = useSubscriptions([sub("https://fcm.googleapis.com/a")]);

      await expect(revokeUserPush(42, client, SIGNED_OUT_PUSH)).resolves.toBeUndefined();

      expect(subs.delete).toHaveBeenCalled();
      expect(subs.eq).toHaveBeenLastCalledWith("user_id", 42);
      expect(console.error).toHaveBeenCalled();
    });

    it("keeps the notice free of personal data and pointed at our own login page", () => {
      expect(SIGNED_OUT_PUSH.url).toBe("/login");
      expect(SIGNED_OUT_PUSH.tag).toBe("signed-out");
    });
  });
});
