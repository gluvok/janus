import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { usePushPermission } from "./use-push-permission";
import { subscribePush } from "@/lib/push-client";

vi.mock("@/lib/push-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/push-client")>()),
  subscribePush: vi.fn(),
}));

// happy-dom has no Notification / PushManager / serviceWorker, so stub what the hook reads.
const notification = { permission: "default", requestPermission: vi.fn() };
const permissionStatus: { onchange: (() => void) | null } = { onchange: null };

function stubNavigator(name: string, value: unknown) {
  Object.defineProperty(navigator, name, { value, configurable: true });
}

function stubSupportedBrowser() {
  vi.stubGlobal("Notification", notification);
  vi.stubGlobal("PushManager", class {});
  stubNavigator("serviceWorker", {
    register: vi.fn(),
    ready: Promise.resolve(),
    getRegistration: vi.fn(),
  });
  stubNavigator("permissions", { query: vi.fn().mockResolvedValue(permissionStatus) });
}

async function mount() {
  const hook = renderHook(() => usePushPermission());
  await act(async () => {}); // let the permissions.query() promise settle
  return hook;
}

describe("usePushPermission", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(subscribePush).mockResolvedValue();
    notification.permission = "default";
    permissionStatus.onchange = null;
    stubSupportedBrowser();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, "serviceWorker");
    Reflect.deleteProperty(navigator, "permissions");
  });

  it("reports unsupported when the browser has no PushManager", async () => {
    vi.unstubAllGlobals();
    stubNavigator("serviceWorker", {});
    vi.stubGlobal("Notification", notification);

    const { result } = await mount();

    expect(result.current.state).toBe("unsupported");
  });

  it("asks the browser for permission on enable() and subscribes once granted", async () => {
    notification.requestPermission.mockResolvedValue("granted");
    const { result } = await mount();
    expect(result.current.state).toBe("default");
    expect(subscribePush).not.toHaveBeenCalled();

    notification.permission = "granted";
    await act(() => result.current.enable());

    expect(notification.requestPermission).toHaveBeenCalledOnce();
    expect(subscribePush).toHaveBeenCalledOnce();
    expect(result.current.state).toBe("granted");
  });

  it("does not subscribe when the user blocks the prompt", async () => {
    notification.requestPermission.mockResolvedValue("denied");
    const { result } = await mount();

    notification.permission = "denied";
    await act(() => result.current.enable());

    expect(result.current.state).toBe("denied");
    expect(subscribePush).not.toHaveBeenCalled();
  });

  it("re-binds an already-allowed device on mount", async () => {
    notification.permission = "granted";

    const { result } = await mount();

    expect(result.current.state).toBe("granted");
    expect(subscribePush).toHaveBeenCalledOnce();
  });

  it("follows the browser's site settings via the permission status", async () => {
    notification.permission = "granted";
    const { result } = await mount();

    notification.permission = "denied";
    act(() => permissionStatus.onchange?.());

    expect(result.current.state).toBe("denied");
  });

  it("does not attach the permission listener if unmounted before the query resolves", async () => {
    // React StrictMode mounts twice; the first mount's listener used to leak and double every sync.
    const { unmount } = renderHook(() => usePushPermission());
    unmount();
    await act(async () => {});

    expect(permissionStatus.onchange).toBeNull();
  });

  it("follows the browser's site settings when the tab becomes visible again", async () => {
    notification.permission = "granted";
    const { result } = await mount();

    notification.permission = "denied";
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(result.current.state).toBe("denied");
  });
});
