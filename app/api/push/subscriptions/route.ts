/**
 * @file app/api/push/subscriptions/route.ts
 * @description Saves or removes this browser's Web Push subscription for the caller.
 */

import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";
import { handleApiRoute, ServiceError } from "@/lib/api-handler";
import { isPushEndpointAllowed } from "@/lib/notifications";
import { NOTIFY_ROLES } from "@/lib/security";
import { supabase } from "@/lib/supabase";

const endpoint = z.string().max(2048).refine(isPushEndpointAllowed, "Unsupported push endpoint");
const subscribeBody = z.object({
  endpoint,
  keys: z.object({ p256dh: z.string().min(1).max(512), auth: z.string().min(1).max(512) }),
});
const unsubscribeBody = z.object({ endpoint });

const INVALID = "Invalid push subscription";

export const POST = handleApiRoute(
  async (request, { user }) => {
    const parsed = subscribeBody.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new ServiceError(INVALID, StatusCodes.BAD_REQUEST);

    const { endpoint, keys } = parsed.data;
    const { error } = await supabase
      .from("push_subscriptions")
      .upsert(
        { endpoint, user_id: user.id, p256dh: keys.p256dh, auth: keys.auth },
        { onConflict: "endpoint" },
      );
    if (error) {
      console.error("Save push subscription failed:", error);
      throw new ServiceError("Failed to save subscription", StatusCodes.INTERNAL_SERVER_ERROR);
    }
    return NextResponse.json({ success: true }, { status: StatusCodes.CREATED });
  },
  { roles: NOTIFY_ROLES },
);

// Any role: someone whose role stopped getting alerts must still be able to drop their own device.
export const DELETE = handleApiRoute(async (request, { user }) => {
  const parsed = unsubscribeBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw new ServiceError(INVALID, StatusCodes.BAD_REQUEST);

  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", parsed.data.endpoint)
    .eq("user_id", user.id);
  if (error) {
    console.error("Delete push subscription failed:", error);
    throw new ServiceError("Failed to remove subscription", StatusCodes.INTERNAL_SERVER_ERROR);
  }
  return NextResponse.json({ success: true });
});
