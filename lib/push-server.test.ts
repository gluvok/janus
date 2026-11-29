import { describe, expect, it, vi, beforeEach } from "vitest";
import webpush from "web-push";

vi.mock("web-push", () => ({
  default: { setVapidDetails: vi.fn(), sendNotification: vi.fn() },
}));
vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn() } }));

import { revokeUserPush, sendPush, SIGNED_OUT_PUSH, type PushPayload } from "./push-server";

type Client = Parameters<typeof revokeUserPush>[1];

const sendNotification = vi.mocked(webpush.sendNotification);
const payload: PushPayload = {
  title: "New entry",
  body: "UP32",
  url: "/entries/automatic?id=1",
  tag: "entry",
};
const sub = (endpoint: string) => ({ endpoint, p256dh: "p", auth: "a" });

/** Stand-in for supabase queries on `push_subscriptions`; `eq` and `in` end the chain, as in the code. */
function useSubscriptions(rows: unknown[] = []) {
  const done = () => Promise.resolve({ data: rows, error: null });
  const q = {
    select: vi.fn(() => q),
    delete: vi.fn(() => q),
    eq: vi.fn(done),
    in: vi.fn(done),
  };
  return { q, client: { from: vi.fn(() => q) } as unknown as Client };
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
      const { client } = useSubscriptions();

      const res = await sendPush(
        [sub("https://fcm.googleapis.com/a"), sub("https://fcm.googleapis.com/b")],
        payload,
        client,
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
      const { q, client } = useSubscriptions();
      sendNotification.mockImplementation(async (s) => {
        if (s.endpoint.endsWith("/gone")) throw { statusCode: 410 };
        return { statusCode: 201, body: "", headers: {} };
      });

      const res = await sendPush(
        [sub("https://fcm.googleapis.com/gone"), sub("https://fcm.googleapis.com/live")],
        payload,
        client,
      );

      expect(res).toEqual({ sent: 1, removed: 1 });
      expect(q.delete).toHaveBeenCalled();
      expect(q.in).toHaveBeenCalledWith("endpoint", ["https://fcm.googleapis.com/gone"]);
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
      const { q, client } = useSubscriptions([sub("https://fcm.googleapis.com/a")]);

      await revokeUserPush(42, client, SIGNED_OUT_PUSH);

      expect(q.select).toHaveBeenCalledWith("endpoint, p256dh, auth");
      expect(q.eq).toHaveBeenNthCalledWith(1, "user_id", 42);
      expect(JSON.parse(sendNotification.mock.calls[0][1] as string)).toEqual(SIGNED_OUT_PUSH);
      expect(q.eq).toHaveBeenLastCalledWith("user_id", 42);
      expect(sendNotification.mock.invocationCallOrder[0]).toBeLessThan(
        q.delete.mock.invocationCallOrder[0],
      );
    });

    it("deletes without sending when there is no notice", async () => {
      const { q, client } = useSubscriptions([sub("https://fcm.googleapis.com/a")]);

      await revokeUserPush(42, client);

      expect(sendNotification).not.toHaveBeenCalled();
      expect(q.select).not.toHaveBeenCalled();
      expect(q.delete).toHaveBeenCalled();
      expect(q.eq).toHaveBeenCalledWith("user_id", 42);
    });

    it("still deletes, and doesn't throw, when the notice can't be sent", async () => {
      vi.stubEnv("VAPID_PRIVATE_KEY", "");
      const { q, client } = useSubscriptions([sub("https://fcm.googleapis.com/a")]);

      await expect(revokeUserPush(42, client, SIGNED_OUT_PUSH)).resolves.toBeUndefined();

      expect(q.delete).toHaveBeenCalled();
      expect(q.eq).toHaveBeenLastCalledWith("user_id", 42);
      expect(console.error).toHaveBeenCalled();
    });
  });
});
