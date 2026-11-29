"use client";

import * as React from "react";
import { readPushState, subscribePush, type PushState } from "@/lib/push-client";

/**
 * Live view of this site's notification permission (follows the browser's site settings),
 * plus `enable()` which shows the browser's own Allow/Block prompt. Must run from a click.
 */
export function usePushPermission() {
  const [state, setState] = React.useState<PushState>(readPushState);

  React.useEffect(() => {
    const sync = () => {
      const next = readPushState();
      setState(next);
      if (next === "granted")
        subscribePush().catch((e) => console.error("Push subscribe failed:", e));
    };
    sync(); // also re-binds an already-allowed device to whoever just logged in

    let status: PermissionStatus | undefined;
    let unmounted = false;
    navigator.permissions
      ?.query({ name: "notifications" })
      .then((s) => {
        if (unmounted) return; // StrictMode's first mount: cleanup already ran, don't leak a listener
        status = s;
        s.onchange = sync;
      })
      .catch(() => {}); // older Safari: visibilitychange below still catches the change
    const onVisible = () => document.visibilityState === "visible" && sync();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      unmounted = true;
      if (status) status.onchange = null;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const enable = React.useCallback(async () => {
    if (readPushState() === "unsupported") return;
    const result = await Notification.requestPermission();
    setState(result);
    if (result === "granted") {
      try {
        await subscribePush();
      } catch (e) {
        console.error("Push subscribe failed:", e);
      }
    }
  }, []);

  return { state, enable };
}
