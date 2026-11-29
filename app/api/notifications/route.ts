import { NextResponse } from "next/server";
import { subDays } from "date-fns";
import { StatusCodes } from "http-status-codes";
import { handleApiRoute, ServiceError } from "@/lib/api-handler";
import { NOTIFICATION_LIMIT, NOTIFICATION_WINDOW_DAYS } from "@/lib/notifications";
import { NOTIFY_ROLES } from "@/lib/security";
import { supabase } from "@/lib/supabase";

// Newest rows within the push TTL window: the bell is the full record when push drops or merges alerts.
export const GET = handleApiRoute(
  async (_request, { user, factory }) => {
    const [list, me] = await Promise.all([
      supabase
        .from("notifications")
        .select("kind, source, ref_id, vehicle_number, weight, created_at")
        .eq("factory_id", factory.id)
        .gte("created_at", subDays(new Date(), NOTIFICATION_WINDOW_DAYS).toISOString())
        .order("created_at", { ascending: false })
        .limit(NOTIFICATION_LIMIT),
      supabase.from("users").select("notifications_seen_at").eq("id", user.id).maybeSingle(),
    ]);
    if (list.error || me.error) {
      console.error("Notifications load failed:", list.error ?? me.error);
      throw new ServiceError("Failed to load notifications", StatusCodes.INTERNAL_SERVER_ERROR);
    }
    const data = (list.data ?? []).map((n) => ({ ...n, weight: Number(n.weight) }));
    return NextResponse.json({ data, seenAt: me.data?.notifications_seen_at ?? null });
  },
  { roles: NOTIFY_ROLES },
);
