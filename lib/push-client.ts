/**
 * @file lib/push-client.ts
 * @description Browser side of Web Push: support check, subscribe, unsubscribe.
 */

import axios from "axios";
import { ApiRoutes } from "@/lib/constants/routes";

export type PushState = "unsupported" | NotificationPermission; // "default" | "granted" | "denied"

/** iPhone Safari only exposes PushManager once the site is added to the Home Screen. */
export function readPushState(): PushState {
  if (typeof window === "undefined") return "unsupported";
  if (
    !("Notification" in window) ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return "unsupported";
  }
  return Notification.permission;
}

// One subscribe at a time: the Allow click, the permission listener and the mount sync can fire
// together, and parallel subscribe() calls can mint two endpoints (one left orphaned in the DB).
let pending: Promise<void> | null = null;

/** Registers the SW and (re)sends this browser's subscription for the logged-in user. Needs "granted". */
export function subscribePush(): Promise<void> {
  pending ??= subscribeOnce().finally(() => {
    pending = null;
  });
  return pending;
}

async function subscribeOnce(): Promise<void> {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key) throw new Error("NEXT_PUBLIC_VAPID_PUBLIC_KEY is not set");
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  // ponytail: a rotated VAPID key makes subscribe() throw for old subscriptions; unsubscribe+retry if keys ever rotate.
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await axios.post(ApiRoutes.PUSH_SUBSCRIPTIONS, sub.toJSON());
}

/** On logout: stop this device getting the previous user's alerts. Never throws. */
export async function unsubscribePush(): Promise<void> {
  try {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    await pending?.catch(() => {}); // a subscribe finishing after this would re-add the row
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    // Bounded so a hung request can never block logout.
    await axios.delete(ApiRoutes.PUSH_SUBSCRIPTIONS, {
      data: { endpoint: sub.endpoint },
      timeout: 5000,
    });
    await sub.unsubscribe();
  } catch (err) {
    console.error("Push unsubscribe failed:", err);
  }
}
