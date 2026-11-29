/**
 * @file lib/push-server.ts
 * @description Sends Web Push to stored subscriptions and drops the ones the browser has discarded.
 */

import webpush from "web-push";
import { NOTIFICATION_WINDOW_DAYS } from "@/lib/notifications";
import { supabase } from "@/lib/supabase";

// How long the push service holds an alert for an offline device (phone or PC with the browser
// closed). Same window as the bell. No Topic header, so the push service delivers every queued
// alert and the service worker does the stacking ("3 new entries") on the device.
const TTL_SECONDS = NOTIFICATION_WINDOW_DAYS * 24 * 60 * 60;
const GONE = new Set([404, 410]); // the browser dropped the subscription

export type PushSub = { endpoint: string; p256dh: string; auth: string };
export type PushPayload = { title: string; body: string; url: string; tag: string; group?: string };

/** Throws when the VAPID env is missing; individual push failures are logged, not thrown. */
export async function sendPush(
  subs: PushSub[],
  payload: PushPayload,
  client = supabase,
): Promise<{ sent: number; removed: number }> {
  const {
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: privateKey,
    VAPID_SUBJECT: subject,
  } = process.env;
  if (!publicKey || !privateKey || !subject) throw new Error("VAPID env vars are not set");
  webpush.setVapidDetails(subject, publicKey, privateKey);
  const body = JSON.stringify(payload);

  // urgency high: Android in Doze holds "normal" pushes until its next maintenance window.
  const results = await Promise.allSettled(
    subs.map((s) =>
      webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        body,
        { TTL: TTL_SECONDS, urgency: "high" },
      ),
    ),
  );
  const gone: string[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") return;
    const code = (r.reason as { statusCode?: number })?.statusCode;
    if (code && GONE.has(code)) gone.push(subs[i].endpoint);
    else console.error("Web push failed:", code ?? r.reason);
  });
  if (gone.length) {
    const { error } = await client.from("push_subscriptions").delete().in("endpoint", gone);
    if (error) console.error("Removing dead push subscriptions failed:", error);
  }

  const sent = results.filter((r) => r.status === "fulfilled").length;
  return { sent, removed: gone.length };
}

/** Pushed to every device of a user whose sessions an admin revoked over a credential change. */
export const SIGNED_OUT_PUSH: PushPayload = {
  title: "Signed out of Mesto",
  body: "Your password or username was changed, so this device was signed out. Sign in again to keep getting alerts.",
  url: "/login",
  tag: "signed-out",
};

/** Stops all alerts to a user's devices, telling them why first when a notice is given. Never throws. */
export async function revokeUserPush(
  userId: number,
  client = supabase,
  notice?: PushPayload,
): Promise<void> {
  if (notice) {
    try {
      const { data, error } = await client
        .from("push_subscriptions")
        .select("endpoint, p256dh, auth")
        .eq("user_id", userId);
      if (error) throw error;
      await sendPush(data ?? [], notice, client);
    } catch (e) {
      console.error("Signed-out push failed:", e); // the sign-out itself must still go through
    }
  }
  const { error } = await client.from("push_subscriptions").delete().eq("user_id", userId);
  if (error) console.error("Removing revoked push subscriptions failed:", error);
}
