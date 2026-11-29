/**
 * @file app/api/push/dispatch/route.ts
 * @description Web Push fan-out for one notification row. Called by pg_net from the notification triggers.
 */

import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";
import type { UserRole } from "@/app/users/types";
import {
  isPushRecipient,
  notificationHref,
  notificationSlug,
  notificationSummary,
  type NotificationRow,
} from "@/lib/notifications";
import { sendPush } from "@/lib/push-server";
import { supabase } from "@/lib/supabase";

// Migration rows carry `source`. Rows from the old schema's trigger (same database) have `unit`
// and `customer_user_id` instead; z.object drops unknown keys, so customer_user_id is ignored.
const body = z.object({
  kind: z.enum(["entry", "weighment"]),
  source: z.enum(["automatic", "manual", "legacy"]).optional(),
  ref_id: z.number().int(),
  factory_id: z.number().int(),
  vehicle_number: z.string(),
  weight: z.coerce.number(),
  unit: z.enum(["kg", "q", "gal"]).optional(),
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
  users: { role: UserRole; factory_id: number; deleted_at: string | null } | null;
};

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

// Public in proxy.ts (no session); the shared secret is the only credential.
export async function POST(req: Request) {
  const secret = process.env.PUSH_DISPATCH_SECRET;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!secret || !publicKey || !privateKey || !subject) {
    console.error(
      "Push dispatch: PUSH_DISPATCH_SECRET, NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT are required",
    );
    return fail("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }
  if (!secretMatches(req.headers.get("x-push-secret"), secret)) {
    return fail("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Invalid notification", StatusCodes.BAD_REQUEST);
  const n: NotificationRow = parsed.data;

  // Narrow in SQL to this factory's users; isPushRecipient applies the role rule.
  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth, users!inner(role, factory_id, deleted_at)")
    .eq("users.factory_id", n.factory_id);
  if (error) {
    console.error("Push dispatch query failed:", error);
    return fail("Failed to load subscriptions", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  const targets = ((data ?? []) as unknown as SubRow[]).filter(
    (s) => s.users && !s.users.deleted_at && isPushRecipient(s.users, n),
  );
  return NextResponse.json(
    await sendPush(targets, {
      title: n.kind === "entry" ? "New entry" : "New weighment",
      body: `${n.vehicle_number} · ${notificationSummary(n)}`,
      url: notificationHref(n),
      // One tag per kind: the service worker clubs same-kind alerts into one counted notification.
      tag: n.kind,
      group: notificationSlug(n.kind),
    }),
  );
}
