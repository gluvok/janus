/**
 * @file app/api/push/dispatch/route.ts
 * @description Web Push fan-out for one notification row. Called by pg_net from push_notification().
 */

import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import webpush from "web-push";
import { z } from "zod";
import { supabase } from "@/db";
import { apiError, StatusCodes } from "@/db/helpers";
import { Role, Unit } from "@/lib/constants/enums";
import { ApiErrorMessage, AuthErrorMessage } from "@/lib/constants/messages";
import {
  isPushRecipient,
  NOTIFICATION_WINDOW_DAYS,
  notificationHref,
  notificationSlug,
  notificationSummary,
  type NotificationRow,
} from "@/lib/notifications";

// How long the push service holds an alert for an offline device (phone or PC with the browser
// closed). Same window as the bell. No Topic header, so alerts don't replace each other.
const TTL_SECONDS = NOTIFICATION_WINDOW_DAYS * 24 * 60 * 60;
const GONE = new Set([404, 410]); // the browser dropped the subscription

const body = z.object({
  kind: z.enum(["entry", "weighment"]),
  ref_id: z.number().int(),
  factory_id: z.number().int(),
  customer_user_id: z.number().int().nullable(),
  vehicle_number: z.string(),
  weight: z.coerce.number(),
  unit: z.enum(Unit),
  created_at: z.string(),
});

function secretMatches(given: string | null, expected: string) {
  const a = Buffer.from(given ?? "");
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

type SubRow = {
  endpoint: string;
  p256dh: string;
  auth: string;
  users: { id: number; role: Role; factory_id: number; deleted_at: string | null } | null;
};

export async function POST(req: NextRequest) {
  const secret = process.env.PUSH_DISPATCH_SECRET;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!secret || !publicKey || !privateKey || !subject) {
    console.error(
      "Push dispatch: PUSH_DISPATCH_SECRET, NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT are required",
    );
    return apiError(AuthErrorMessage.INTERNAL_SERVER_ERROR, StatusCodes.INTERNAL_SERVER_ERROR);
  }
  if (!secretMatches(req.headers.get("x-push-secret"), secret)) {
    return apiError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid notification", StatusCodes.BAD_REQUEST);
  const n: NotificationRow = parsed.data;

  // Narrow in SQL to this factory's users plus the customer; isPushRecipient applies the role rules.
  const scope = `factory_id.eq.${n.factory_id}${n.customer_user_id ? `,id.eq.${n.customer_user_id}` : ""}`;
  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth, users!inner(id, role, factory_id, deleted_at)")
    .or(scope, { referencedTable: "users" });
  if (error) {
    console.error("Push dispatch query failed:", error);
    return apiError(ApiErrorMessage.DATABASE_QUERY_FAILED, StatusCodes.INTERNAL_SERVER_ERROR);
  }

  const targets = ((data ?? []) as unknown as SubRow[]).filter(
    (s) => s.users && !s.users.deleted_at && isPushRecipient(s.users, n),
  );
  webpush.setVapidDetails(subject, publicKey, privateKey);
  const payload = JSON.stringify({
    title: n.kind === "entry" ? "New entry" : "New weighment",
    body: `${n.vehicle_number} · ${notificationSummary(n)}`,
    url: notificationHref(n),
    // One tag per kind: the service worker clubs same-kind alerts into one counted notification.
    tag: n.kind,
    group: notificationSlug(n.kind),
  });

  const results = await Promise.allSettled(
    targets.map((s) =>
      webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        payload,
        { TTL: TTL_SECONDS },
      ),
    ),
  );
  const gone: string[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") return;
    const code = (r.reason as { statusCode?: number })?.statusCode;
    if (code && GONE.has(code)) gone.push(targets[i].endpoint);
    else console.error("Web push failed:", code ?? r.reason);
  });
  if (gone.length) {
    const { error: delError } = await supabase
      .from("push_subscriptions")
      .delete()
      .in("endpoint", gone);
    if (delError) console.error("Removing dead push subscriptions failed:", delError);
  }

  const sent = results.filter((r) => r.status === "fulfilled").length;
  return NextResponse.json({ sent, removed: gone.length });
}
