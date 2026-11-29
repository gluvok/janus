/**
 * @file lib/notifications.ts
 * @description Text, link and recipient rules shared by the bell and web push.
 */

import { PermissionKey, ProjectSlug, Role } from "@/lib/constants/enums";
import { hasPermission } from "@/lib/store/access";
import type { DashboardNotification } from "@/types";

/**
 * How far back the bell lists, and how long push services hold an alert for an offline device.
 * Kept equal on purpose: push can drop or merge alerts on any device (phone or PC, browser closed,
 * long absence), so the bell is the full record for the same 7 days. Under every push service's TTL cap.
 */
export const NOTIFICATION_WINDOW_DAYS = 7;
/** Rows the bell lists; the entries/weighments pages hold anything older. */
export const NOTIFICATION_LIMIT = 50;

/** A full `notifications` row, as pg_net posts it to /api/push/dispatch. */
export type NotificationRow = DashboardNotification & {
  factory_id: number;
  customer_user_id: number | null;
};

export const notificationSlug = (kind: DashboardNotification["kind"]) =>
  kind === "entry" ? ProjectSlug.ENTRIES : ProjectSlug.WEIGHMENTS;

export const notificationHref = (n: DashboardNotification) =>
  `/projects/${notificationSlug(n.kind)}?search=${encodeURIComponent(n.vehicle_number)}`;

export const notificationSummary = (n: DashboardNotification) =>
  `${n.kind === "entry" ? "Entry" : "Weighment · net"} · ${n.weight.toLocaleString()} ${n.unit}`;

/** Same audience as GET /api/notifications and the realtime listen policy. */
export function isPushRecipient(
  user: { id: number; role: Role; factory_id: number },
  n: NotificationRow,
): boolean {
  if (!hasPermission(user.role, notificationSlug(n.kind), PermissionKey.READ)) return false;
  return user.role === Role.BASE
    ? user.id === n.customer_user_id
    : user.factory_id === n.factory_id;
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
