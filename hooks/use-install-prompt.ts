"use client";

import * as React from "react";

// Not in lib.dom: Chrome/Edge only. Fired once the site is installable; no event = installed or not offered.
type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void> };

// Module level so an event fired before React mounts isn't lost.
let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  // No preventDefault(): Chrome on Android still shows its own install banner.
  window.addEventListener("beforeinstallprompt", (e) => {
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    emit();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const canInstallNow = () => deferred !== null;
const canInstallOnServer = () => false;

/** Whether the browser will install the site for us, and `install()` to show its dialog. */
export function useInstallPrompt(): { canInstall: boolean; install: () => Promise<void> } {
  const canInstall = React.useSyncExternalStore(subscribe, canInstallNow, canInstallOnServer);
  const install = React.useCallback(async () => {
    const e = deferred;
    if (!e) return;
    deferred = null; // the browser allows prompt() only once per event
    emit();
    await e.prompt();
  }, []);
  return { canInstall, install };
}

/** iPhone/iPad Safari: the site can't install itself, the user must use Share → Add to Home Screen. */
export function isIosBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); // iPadOS poses as a Mac
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !standalone;
}
