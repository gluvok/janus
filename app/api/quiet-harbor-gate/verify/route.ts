import { NextResponse } from "next/server";
import { handleAdminApiRoute } from "@/lib/api/admin-route-handler";

/** The admin panel's password screen: answers only when the password is right. */
export const POST = handleAdminApiRoute(async () => NextResponse.json({ data: { ok: true } }));
