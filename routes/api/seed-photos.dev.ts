import { defineHandler } from "void";
import { storage } from "void/storage";

// Development only: lets the Node seed scripts put photos into the local R2 bucket.
// Keys are `<factoryId>/<file>`, the layout entries' `images` arrays point at.
const KEY = /^[0-9]+\/[^/]+$/;

export const PUT = defineHandler(async (c) => {
  const key = c.req.query("key") ?? "";
  if (!KEY.test(key)) return c.json({ error: "key must look like <factoryId>/<file>" }, 400);

  await storage.put(key, await c.req.arrayBuffer(), {
    httpMetadata: { contentType: c.req.header("content-type") ?? "application/octet-stream" },
  });
  return c.json({ key });
});
