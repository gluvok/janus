/**
 * @file app/api/push/subscriptions/route.ts
 * @description Saves or removes this browser's Web Push subscription for the caller.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { withAuth, apiError, StatusCodes, forbiddenError, hasPermission } from "@/db/helpers";
import { PermissionKey, ProjectSlug } from "@/lib/constants/enums";
import { ApiErrorMessage } from "@/lib/constants/messages";
import { isPushEndpointAllowed } from "@/lib/notifications";

const endpoint = z.string().max(2048).refine(isPushEndpointAllowed, "Unsupported push endpoint");
const subscribeBody = z.object({
  endpoint,
  keys: z.object({ p256dh: z.string().min(1).max(512), auth: z.string().min(1).max(512) }),
});
const unsubscribeBody = z.object({ endpoint });

const INVALID = "Invalid push subscription";

export const POST = withAuth(async (req, user, client) => {
  const canRead =
    hasPermission(user, ProjectSlug.ENTRIES, PermissionKey.READ) ||
    hasPermission(user, ProjectSlug.WEIGHMENTS, PermissionKey.READ);
  if (!canRead) return forbiddenError();

  const parsed = subscribeBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(INVALID, StatusCodes.BAD_REQUEST);

  const { endpoint, keys } = parsed.data;
  const { error } = await client
    .from("push_subscriptions")
    .upsert(
      { endpoint, user_id: Number(user.sub), p256dh: keys.p256dh, auth: keys.auth },
      { onConflict: "endpoint" },
    );
  if (error) {
    console.error("Save push subscription failed:", error);
    return apiError(ApiErrorMessage.DATABASE_QUERY_FAILED, StatusCodes.INTERNAL_SERVER_ERROR);
  }
  return NextResponse.json({ success: true }, { status: StatusCodes.CREATED });
});

export const DELETE = withAuth(async (req, user, client) => {
  const parsed = unsubscribeBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(INVALID, StatusCodes.BAD_REQUEST);

  const { error } = await client
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", parsed.data.endpoint)
    .eq("user_id", Number(user.sub));
  if (error) {
    console.error("Delete push subscription failed:", error);
    return apiError(ApiErrorMessage.DATABASE_QUERY_FAILED, StatusCodes.INTERNAL_SERVER_ERROR);
  }
  return NextResponse.json({ success: true });
});
