import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { isIosBrowser, useInstallPrompt } from "./use-install-prompt";

function fireInstallPrompt() {
  const e = Object.assign(new Event("beforeinstallprompt"), {
    prompt: vi.fn().mockResolvedValue(undefined),
  });
  act(() => {
    window.dispatchEvent(e);
  });
  return e;
}

function stubNavigator(name: string, value: unknown) {
  Object.defineProperty(navigator, name, { value, configurable: true });
}

function stubStandalone(matches: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: matches && q.includes("standalone") }));
}

describe("useInstallPrompt", () => {
  // The kept event is module state; appinstalled clears it between tests.
  beforeEach(() => window.dispatchEvent(new Event("appinstalled")));

  it("offers install once the browser fires beforeinstallprompt, and prompts only once", async () => {
    const { result } = renderHook(() => useInstallPrompt());
    expect(result.current.canInstall).toBe(false);

    const e = fireInstallPrompt();
    expect(result.current.canInstall).toBe(true);
    expect(e.defaultPrevented).toBe(false); // Chrome's own install banner still shows

    await act(() => result.current.install());
    await act(() => result.current.install());

    expect(e.prompt).toHaveBeenCalledOnce();
    expect(result.current.canInstall).toBe(false);
  });

  it("stops offering install once the app is installed", () => {
    const { result } = renderHook(() => useInstallPrompt());
    fireInstallPrompt();

    act(() => {
      window.dispatchEvent(new Event("appinstalled"));
    });

    expect(result.current.canInstall).toBe(false);
  });
});

describe("isIosBrowser", () => {
  beforeEach(() => stubStandalone(false));

  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "userAgent");
    Reflect.deleteProperty(navigator, "platform");
    Reflect.deleteProperty(navigator, "maxTouchPoints");
    Reflect.deleteProperty(navigator, "standalone");
  });

  it("is true for iPhone Safari", () => {
    stubNavigator("userAgent", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)");
    expect(isIosBrowser()).toBe(true);
  });

  it("is true for an iPad that reports itself as a Mac", () => {
    stubNavigator("userAgent", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)");
    stubNavigator("platform", "MacIntel");
    stubNavigator("maxTouchPoints", 5);
    expect(isIosBrowser()).toBe(true);
  });

  it("is false for a real Mac and for Android", () => {
    stubNavigator("platform", "MacIntel");
    stubNavigator("maxTouchPoints", 0);
    expect(isIosBrowser()).toBe(false);

    stubNavigator("userAgent", "Mozilla/5.0 (Linux; Android 14; Redmi Note 13)");
    stubNavigator("platform", "Linux armv8l");
    expect(isIosBrowser()).toBe(false);
  });

  it("is false once opened from the Home Screen", () => {
    stubNavigator("userAgent", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)");
    stubNavigator("standalone", true);
    expect(isIosBrowser()).toBe(false);

    Reflect.deleteProperty(navigator, "standalone");
    stubStandalone(true);
    expect(isIosBrowser()).toBe(false);
  });
});
