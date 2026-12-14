import { env } from "cloudflare:workers";
import { defineHandler } from "void";
import * as z from "zod";

import { authenticateCenter } from "@/device-ingest/center-auth";
import { recordAutomaticEntry } from "@/device-ingest/pairing";

// POST /api/entries/automatic: a scale reading from a center device (x-api-key). One D1 batch
// records it and pairs it with the plate's previous reading (src/device-ingest/pairing.ts).
// ponytail: skeleton; no plate regex and no photos (images stored as []), added with input.ts/images.ts.
const idempotencyKeySchema = z.uuidv7();
const NO_PLATE = "NO_PLATE_DETECTED";

/** created_at from the UUIDv7's first 48 bits (epoch ms), ISO with ms and Z. */
const createdAtFromUuidv7 = (key: string) =>
  new Date(parseInt(key.replace(/-/g, "").slice(0, 12), 16)).toISOString();

export const POST = defineHandler(async (c) => {
  try {
    const center = await authenticateCenter(env.DB, c.req.header("x-api-key"));
    if (!center) return c.json({ error: "Unauthorized" }, 401);

    const key = idempotencyKeySchema.safeParse(c.req.header("idempotency-key"));
    if (!key.success) return c.json({ error: "Idempotency-Key header must be a UUIDv7." }, 400);

    const isMultipart = c.req.header("content-type")?.startsWith("multipart/form-data");
    const form = isMultipart ? await c.req.raw.formData().catch(() => null) : null;
    if (!form) return c.json({ error: "Expected multipart form data." }, 400);

    const weight = Math.round(Number(form.get("weight")));
    if (!Number.isSafeInteger(weight) || weight < 1) {
      return c.json({ error: "Weight must be at least 1 kg." }, 400);
    }
    const plateField = form.get("vehicle_number");
    const plate = typeof plateField === "string" ? plateField.trim().toUpperCase() : "";
    const idempotencyKey = key.data.toLowerCase();

    const { created, row } = await recordAutomaticEntry(env.DB, {
      centerId: center.id,
      factoryId: center.factoryId,
      vehicleNumber: plate || NO_PLATE,
      weight,
      images: "[]",
      idempotencyKey,
      createdAt: createdAtFromUuidv7(idempotencyKey),
    });
    if (!row) {
      console.error("entries/automatic: readback failed", { centerId: center.id, idempotencyKey });
      return c.json({ error: "Internal Server Error" }, 500);
    }
    if (!created && row.center_id !== center.id) {
      return c.json({ error: "Idempotency key conflict." }, 409);
    }
    const data = { entry_id: row.entry_id, type: row.type, weighment_id: row.weighment_id };
    if (!created) return c.json({ data, message: "Entry already recorded." }, 200);
    return c.json({ data, message: "Entry recorded successfully." }, 201);
  } catch (error) {
    console.error("entries/automatic: batch failed", error);
    return c.json({ error: "Internal Server Error" }, 500);
  }
});
