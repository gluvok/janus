import { defineHandler } from "void";
import { requireAuth } from "void/auth";
import { storage } from "void/storage";

// GET /api/photos/<factoryId>/<file>: an entry photo. Keys start with the factory id, so a user
// can only read their own factory's photos.
const KEY = /^(\d+)\/[\w.-]+$/;

export const GET = defineHandler(async (c) => {
  const user = requireAuth(c);
  const key = c.req.param("key") ?? "";
  const match = KEY.exec(key);
  if (!match || Number(match[1]) !== user.factoryId) return c.notFound();

  const object = await storage.get(key);
  if (!object) return c.notFound();

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Disposition", "attachment");
  return new Response(object.body, { headers });
});
