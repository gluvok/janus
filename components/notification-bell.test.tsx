import { StrictMode } from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import axios from "axios";
import { createClient } from "@supabase/supabase-js";
import { Role, Unit } from "@/lib/constants/enums";
import { ApiRoutes } from "@/lib/constants/routes";
import { useAuthStore } from "@/lib/store";
import type { PushState } from "@/lib/push-client";
import { NotificationBell } from "./notification-bell";

const { handlers, channel, fakeClient } = vi.hoisted(() => {
  const handlers: {
    onBroadcast?: (m: { payload: unknown }) => void;
    onStatus?: (s: string) => void;
  } = {};
  const channel = {
    on: vi.fn((_t: unknown, _f: unknown, cb: typeof handlers.onBroadcast) => {
      handlers.onBroadcast = cb;
      return channel;
    }),
    subscribe: vi.fn((cb: typeof handlers.onStatus) => {
      handlers.onStatus = cb;
      return channel;
    }),
  };
  const fakeClient = {
    realtime: { setAuth: vi.fn() },
    channel: vi.fn(() => channel),
    removeChannel: vi.fn(),
  };
  return { handlers, channel, fakeClient };
});

const pushMock = vi.hoisted(() => ({
  state: "unsupported" as PushState,
  enable: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn(() => fakeClient) }));
vi.mock("axios");
vi.mock("@/hooks/use-push-permission", () => ({ usePushPermission: () => pushMock }));
const installMock = vi.hoisted(() => ({ canInstall: false, install: vi.fn() }));
vi.mock("@/hooks/use-install-prompt", () => ({
  useInstallPrompt: () => installMock,
  isIosBrowser: () => false,
}));

const DISMISSED_KEY = "janus:push-prompt-dismissed";

const entry = {
  kind: "entry",
  ref_id: 1,
  vehicle_number: "UP32AB1234",
  weight: 15000,
  unit: Unit.KG,
  created_at: new Date().toISOString(),
};

let list: unknown[] = [];

const loginAs = (role: Role) =>
  useAuthStore.setState({
    hydrated: true,
    user: { username: "op", name: "Op", role } as ReturnType<typeof useAuthStore.getState>["user"],
  });

const listCalls = () =>
  vi.mocked(axios.get).mock.calls.filter(([url]) => url === ApiRoutes.NOTIFICATIONS).length;

/** Renders the bell and waits until the channel has subscribed. */
async function renderSubscribed() {
  const view = render(<NotificationBell />);
  await waitFor(() => expect(channel.subscribe).toHaveBeenCalled());
  await act(async () => handlers.onStatus?.("SUBSCRIBED"));
  return view;
}

describe("NotificationBell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete handlers.onBroadcast;
    delete handlers.onStatus;
    list = [entry];
    pushMock.state = "unsupported";
    installMock.canInstall = false;
    sessionStorage.clear();
    vi.mocked(axios.get).mockImplementation(async (url: string) =>
      url === ApiRoutes.REALTIME_TOKEN
        ? {
            data: {
              token: "t",
              url: "u",
              anonKey: "k",
              topic: "factory:1",
              expiresAt: Date.now() + 3600e3,
            },
          }
        : { data: { data: list, seenAt: null } },
    );
    vi.mocked(axios.post).mockImplementation(async () => ({
      data: { seenAt: new Date(Date.now() + 1000).toISOString() },
    }));
    loginAs(Role.OPERATOR);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("subscribes to the private topic from the token, authorising before subscribe", async () => {
    await renderSubscribed();

    expect(createClient).toHaveBeenCalledWith(
      "u",
      "k",
      expect.objectContaining({ accessToken: expect.any(Function) }),
    );
    const [, , opts] = vi.mocked(createClient).mock.calls[0];
    await expect(opts?.accessToken?.()).resolves.toBe("t");
    expect(fakeClient.channel).toHaveBeenCalledWith("factory:1", { config: { private: true } });
    expect(fakeClient.realtime.setAuth).toHaveBeenCalledWith("t");
    expect(fakeClient.realtime.setAuth.mock.invocationCallOrder[0]).toBeLessThan(
      channel.subscribe.mock.invocationCallOrder[0],
    );
  });

  it("shows a pushed notification as unread without polling", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    list = [];
    await renderSubscribed();

    act(() =>
      handlers.onBroadcast?.({
        payload: { ...entry, ref_id: 2, weight: "1500", created_at: new Date().toISOString() },
      }),
    );
    expect(await screen.findByRole("button", { name: /1 unread/i })).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(listCalls()).toBe(2); // mount + SUBSCRIBED, nothing on a timer

    fireEvent.click(screen.getByRole("button", { name: /notifications/i }));
    expect(await screen.findByText(/1,500 kg/i)).toBeInTheDocument(); // string weight coerced
  });

  it("marks seen on the server when opened and clears the count", async () => {
    await renderSubscribed();
    const bell = await screen.findByRole("button", { name: /1 unread/i });

    fireEvent.click(bell);
    expect(await screen.findByText("UP32AB1234")).toBeInTheDocument();
    expect(axios.post).toHaveBeenCalledWith(ApiRoutes.NOTIFICATIONS_SEEN);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /notifications/i })).not.toHaveAccessibleName(
        /unread/i,
      ),
    );
  });

  it("ignores a duplicate push of the same kind and ref_id", async () => {
    await renderSubscribed();
    await screen.findByRole("button", { name: /1 unread/i });

    act(() => handlers.onBroadcast?.({ payload: { ...entry } }));

    expect(screen.getByRole("button", { name: /1 unread/i })).toBeInTheDocument();
  });

  it("removes the channel and stops the token refresh on unmount", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { unmount } = await renderSubscribed();

    unmount();

    expect(fakeClient.removeChannel).toHaveBeenCalledWith(channel);
    await vi.advanceTimersByTimeAsync(3600e3);
    const tokenCalls = vi
      .mocked(axios.get)
      .mock.calls.filter(([url]) => url === ApiRoutes.REALTIME_TOKEN).length;
    expect(tokenCalls).toBe(1);
  });

  const tokenCalls = () =>
    vi.mocked(axios.get).mock.calls.filter(([url]) => url === ApiRoutes.REALTIME_TOKEN).length;

  it("does not retry the token on a 4xx", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(axios.isAxiosError).mockReturnValue(true);
    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === ApiRoutes.REALTIME_TOKEN) throw { response: { status: 403 } };
      return { data: { data: list, seenAt: null } };
    });
    render(<NotificationBell />);
    await waitFor(() => expect(tokenCalls()).toBe(1));

    await act(() => vi.advanceTimersByTimeAsync(120_000));
    expect(tokenCalls()).toBe(1);
  });

  it("fetches a fresh token when the channel join is refused", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderSubscribed();

    await act(async () => handlers.onStatus?.("CHANNEL_ERROR"));
    await act(() => vi.advanceTimersByTimeAsync(30_000));

    expect(tokenCalls()).toBe(2);
    expect(fakeClient.realtime.setAuth).toHaveBeenCalledTimes(2);
    expect(createClient).toHaveBeenCalledTimes(1); // same client, new token
  });

  it("creates a single client and channel under StrictMode double-invoke", async () => {
    render(
      <StrictMode>
        <NotificationBell />
      </StrictMode>,
    );
    await waitFor(() => expect(channel.subscribe).toHaveBeenCalled());

    expect(createClient).toHaveBeenCalledTimes(1);
    expect(fakeClient.channel).toHaveBeenCalledTimes(1);
  });

  it("links each item to its table filtered by plate", async () => {
    await renderSubscribed();
    fireEvent.click(await screen.findByRole("button", { name: /notifications/i }));
    const link = await screen.findByRole("link", { name: /UP32AB1234/ });
    expect(link).toHaveAttribute("href", "/projects/entries?search=UP32AB1234");
  });

  describe("allow-notifications prompt", () => {
    const dialog = () => screen.queryByRole("dialog", { name: /allow notifications/i });

    it("asks on open while permission is undecided; Allow calls enable and closes", async () => {
      pushMock.state = "default";
      await renderSubscribed();
      expect(dialog()).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Allow" }));

      expect(pushMock.enable).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(dialog()).not.toBeInTheDocument());
    });

    it("Not now closes it, remembers for this visit, and stays quiet on re-render", async () => {
      pushMock.state = "default";
      const { unmount } = await renderSubscribed();

      fireEvent.click(screen.getByRole("button", { name: "Not now" }));

      await waitFor(() => expect(dialog()).not.toBeInTheDocument());
      expect(sessionStorage.getItem(DISMISSED_KEY)).toBe("1");
      expect(pushMock.enable).not.toHaveBeenCalled();
      unmount();
      await renderSubscribed();
      expect(dialog()).not.toBeInTheDocument();
    });

    it("records dismissal when closed with Escape", async () => {
      pushMock.state = "default";
      await renderSubscribed();

      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

      await waitFor(() => expect(dialog()).not.toBeInTheDocument());
      expect(sessionStorage.getItem(DISMISSED_KEY)).toBe("1");
    });

    it("still closes when sessionStorage throws (Safari private mode)", async () => {
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new DOMException("quota", "QuotaExceededError");
      });
      pushMock.state = "default";
      await renderSubscribed();

      fireEvent.click(screen.getByRole("button", { name: "Not now" }));

      await waitFor(() => expect(dialog()).not.toBeInTheDocument());
    });

    it.each(["granted", "denied", "unsupported"] as const)(
      "does not ask when %s",
      async (state) => {
        pushMock.state = state;
        await renderSubscribed();
        expect(dialog()).not.toBeInTheDocument();
      },
    );
  });

  describe("bell push status", () => {
    async function openBell() {
      sessionStorage.setItem(DISMISSED_KEY, "1"); // keep the modal prompt out of the way
      await renderSubscribed();
      fireEvent.click(await screen.findByRole("button", { name: /notifications/i }));
    }

    it("offers a button to turn alerts on while undecided", async () => {
      pushMock.state = "default";
      await openBell();

      fireEvent.click(
        await screen.findByRole("button", { name: "Turn on alerts for this device" }),
      );

      expect(pushMock.enable).toHaveBeenCalledTimes(1);
    });

    it.each([
      ["granted", /Alerts are on for this device/],
      ["denied", /site settings/],
      ["unsupported", /Add to Home Screen/],
    ] as const)("shows the %s guidance", async (state, text) => {
      pushMock.state = state;
      await openBell();

      expect(await screen.findByText(text)).toBeInTheDocument();
    });

    it("offers to install the app when the browser allows it", async () => {
      installMock.canInstall = true;
      await openBell();

      fireEvent.click(await screen.findByRole("button", { name: "Install app on this device" }));

      expect(installMock.install).toHaveBeenCalledTimes(1);
    });

    it("hides the install button when the browser can't install", async () => {
      await openBell();

      await screen.findByText(/Add to Home Screen/);
      expect(screen.queryByRole("button", { name: /install app/i })).not.toBeInTheDocument();
    });
  });

  describe("app icon badge", () => {
    const setClearAppBadge = (value: (() => Promise<void>) | undefined) =>
      Object.defineProperty(navigator, "clearAppBadge", { value, configurable: true });

    async function openBell() {
      sessionStorage.setItem(DISMISSED_KEY, "1");
      await renderSubscribed();
      fireEvent.click(await screen.findByRole("button", { name: /notifications/i }));
    }

    afterEach(() => {
      Reflect.deleteProperty(navigator, "clearAppBadge");
    });

    it("clears the icon count once when opened with unread items", async () => {
      // Rejects to prove a refused badge call is swallowed (vitest fails on unhandled rejections).
      const clear = vi.fn().mockRejectedValue(new DOMException("denied", "NotAllowedError"));
      setClearAppBadge(clear);
      await renderSubscribed();
      fireEvent.click(await screen.findByRole("button", { name: /1 unread/i }));

      await screen.findByText("UP32AB1234");
      expect(clear).toHaveBeenCalledTimes(1);
    });

    it("leaves the icon alone when there is nothing unread", async () => {
      const clear = vi.fn().mockResolvedValue(undefined);
      setClearAppBadge(clear);
      list = [];
      await openBell();

      await screen.findByText("Nothing new.");
      expect(clear).not.toHaveBeenCalled();
    });

    it("still opens and marks seen when the browser has no icon count", async () => {
      setClearAppBadge(undefined);
      await openBell();

      expect(await screen.findByText("UP32AB1234")).toBeInTheDocument();
      expect(axios.post).toHaveBeenCalledWith(ApiRoutes.NOTIFICATIONS_SEEN);
    });
  });

  it("renders nothing and fetches nothing for roles without entries or weighments access", () => {
    loginAs(Role.HARDWARE);
    const { container } = render(<NotificationBell />);
    expect(container).toBeEmptyDOMElement();
    expect(axios.get).not.toHaveBeenCalled();
  });
});
