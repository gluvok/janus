/**
 * @file lib/notifications.ts
 * @description Text, link and recipient rules shared by the bell and web push.
 */

import type { UserRole } from "@/app/users/types";
import { NOTIFY_ROLES, isRoleAllowed } from "@/lib/security";

/**
 * How far back the bell lists, and how long push services hold an alert for an offline device.
 * Kept equal on purpose: push can drop or merge alerts on any device (phone or PC, browser closed,
 * long absence), so the bell is the full record for the same 7 days. Under every push service's TTL cap.
 */
export const NOTIFICATION_WINDOW_DAYS = 7;
/** Rows the bell lists; the entries/weighments pages hold anything older. */
export const NOTIFICATION_LIMIT = 50;

/** `legacy` rows come from the old schema's triggers, which still run on the same database. */
export type NotificationSource = "automatic" | "manual" | "legacy";

export type DashboardNotification = {
  kind: "entry" | "weighment";
  source: NotificationSource;
  ref_id: number;
  vehicle_number: string;
  weight: number; // kg
  created_at: string;
};

/** A `notifications` row as pg_net posts it to /api/push/dispatch. Legacy rows carry `unit` and no migration `source`. */
export type NotificationRow = Omit<DashboardNotification, "source"> & {
  source?: NotificationSource;
  factory_id: number;
  unit?: string;
};

export const notificationSlug = (kind: DashboardNotification["kind"]) =>
  kind === "entry" ? "entries" : "weighments";

/** The row's own page (`?id=` opens it); legacy rows have no such page, so they get the list. */
export const notificationHref = (n: Pick<NotificationRow, "kind" | "source" | "ref_id">) =>
  n.source === "automatic" || n.source === "manual"
    ? `/${notificationSlug(n.kind)}/${n.source}?id=${n.ref_id}`
    : `/${notificationSlug(n.kind)}`;

export const notificationSummary = (n: Pick<NotificationRow, "kind" | "weight" | "unit">) =>
  `${n.kind === "entry" ? "Entry" : "Weighment · net"} · ${n.weight.toLocaleString()} ${n.unit ?? "kg"}`;

/** Same audience as GET /api/notifications and the realtime listen policy. */
export function isPushRecipient(
  user: { role: UserRole; factory_id: number },
  n: Pick<NotificationRow, "factory_id">,
): boolean {
  return isRoleAllowed(NOTIFY_ROLES, user.role) && user.factory_id === n.factory_id;
}

// ponytail: fixed list of the big browser push services (Chrome/Edge-Android FCM, Safari, Firefox, Edge-desktop WNS); add a host when a browser's endpoint gets rejected.
const PUSH_HOSTS =
  /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

/** The server POSTs to a subscription's endpoint, so only real push services are accepted. */
export function isPushEndpointAllowed(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && PUSH_HOSTS.test(url.hostname);
  } catch {
    return false;
  }
}
