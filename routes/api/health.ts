// GET /api/health
// Public, so the keep-warm cron needs no credentials. Reports whether the app can reach its
// database. Every answer, the 429 included, is never cached.
import { env } from "cloudflare:workers";
import { defineHandler } from "void";

import { clientIp, enforceRateLimit } from "@/server/rate-limit/enforce";

const NO_STORE = { "Cache-Control": "no-store" };
const SERVICE_UNAVAILABLE = 503;

export const GET = defineHandler(async (c) => {
  const limited = await enforceRateLimit("health", clientIp(c.req.raw));
  if (limited) {
    limited.headers.set("Cache-Control", "no-store");
    return limited;
  }

  try {
    await env.DB.prepare("SELECT id FROM factories LIMIT 1").first();
  } catch (err: unknown) {
    console.error("[GET /api/health] Database check failed:", err);
    return Response.json({ status: "error" }, { status: SERVICE_UNAVAILABLE, headers: NO_STORE });
  }
  return Response.json({ status: "ok" }, { headers: NO_STORE });
});
