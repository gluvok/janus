import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import axios from "axios";
import { subscribePush, unsubscribePush } from "./push-client";

vi.mock("axios");

const sub = {
  endpoint: "https://fcm.googleapis.com/fcm/send/abc",
  toJSON: () => ({}),
  unsubscribe: vi.fn(),
};
const pushManager = { getSubscription: vi.fn(), subscribe: vi.fn() };

describe("push-client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "test-key");
    pushManager.getSubscription.mockResolvedValue(null);
    pushManager.subscribe.mockResolvedValue(sub);
    Object.defineProperty(navigator, "serviceWorker", {
      value: {
        register: vi.fn().mockResolvedValue({ pushManager }),
        ready: Promise.resolve(),
        getRegistration: vi.fn().mockResolvedValue({ pushManager }),
      },
      configurable: true,
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    Reflect.deleteProperty(navigator, "serviceWorker");
  });

  it("runs one subscribe when called again before the first finishes", async () => {
    // The Allow click and the permission listener both fire; two subscribe() calls can mint two endpoints.
    await Promise.all([subscribePush(), subscribePush()]);

    expect(pushManager.subscribe).toHaveBeenCalledTimes(1);
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(axios.post).toHaveBeenCalledWith("/api/push/subscriptions", {});
  });

  it("subscribes again after the previous call settled", async () => {
    await subscribePush();
    await subscribePush();

    expect(axios.post).toHaveBeenCalledTimes(2);
  });

  it("logout waits for a subscribe in flight, so it removes that endpoint", async () => {
    pushManager.getSubscription.mockResolvedValueOnce(null).mockResolvedValue(sub);

    const subscribing = subscribePush();
    await unsubscribePush();
    await subscribing;

    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(axios.delete).toHaveBeenCalledWith(
      "/api/push/subscriptions",
      expect.objectContaining({ data: { endpoint: sub.endpoint }, timeout: 5000 }),
    );
    expect(vi.mocked(axios.post).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(axios.delete).mock.invocationCallOrder[0],
    );
  });

  it("never throws on logout, even when the server request fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    pushManager.getSubscription.mockResolvedValue(sub);
    vi.mocked(axios.delete).mockRejectedValue(new Error("offline"));

    await expect(unsubscribePush()).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
});
