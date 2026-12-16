import { env } from "cloudflare:workers";
import { defineHandler, type CloudContext } from "void";
import { requireAuth } from "void/auth";
import { storage } from "void/storage";

import { authorizeFactoryByKey } from "@/server/auth/factory-auth";
import { withFactoryErrorCode } from "@/server/factory-api/read";
import { toErrorResponse } from "@/server/http/errors";

// GET /api/photos/<factoryId>/<file>: an entry photo. Keys start with the factory id, so both
// session staff and /api/v1 systems (via x-api-key) can only read their own factory's photos.
const KEY = /^(\d+)\/[\w.-]+$/;

async function resolveFactoryId(c: CloudContext): Promise<number | Response> {
  if (c.req.header("x-api-key") === undefined) {
    return requireAuth(c).factoryId;
  }
  try {
    const auth = await authorizeFactoryByKey(env.DB, c.req.raw);
    if (auth instanceof Response) return await withFactoryErrorCode(auth);
    return auth.id;
  } catch (err: unknown) {
    return await withFactoryErrorCode(toErrorResponse(err));
  }
}

export const GET = defineHandler(async (c) => {
  const resolved = await resolveFactoryId(c);
  if (resolved instanceof Response) return resolved;

  const key = c.req.param("key") ?? "";
  const match = KEY.exec(key);
  if (!match || Number(match[1]) !== resolved) return c.notFound();

  const object = await storage.get(key);
  if (!object) return c.notFound();

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Disposition", "attachment");
  return new Response(object.body, { headers });
});
