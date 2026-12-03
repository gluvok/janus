import assert from "node:assert/strict";
import { test } from "vitest";
import { manualWeighment, jpeg } from "./fixtures.ts";
import {
  detectImageType,
  IMAGE_EXTENSIONS,
  imageFilesSchema,
  MAX_IMAGE_BYTES,
} from "../../lib/validation/images.ts";
import { createManualWeighmentSchema } from "../../lib/schemas/weighments/index.ts";

test("imageFilesSchema and detectImageType", () => {
  // imageFilesSchema: <= 1 MB each, image MIME only, max 3 per reading
  assert.ok(imageFilesSchema.safeParse([jpeg(MAX_IMAGE_BYTES)]).success);
  assert.ok(!imageFilesSchema.safeParse([jpeg(MAX_IMAGE_BYTES + 1)]).success);
  assert.ok(!imageFilesSchema.safeParse([jpeg(10), jpeg(10), jpeg(10), jpeg(10)]).success);
  assert.ok(
    !imageFilesSchema.safeParse([new File(["x"], "a.pdf", { type: "application/pdf" })]).success,
  );
  assert.ok(
    !createManualWeighmentSchema.safeParse({
      ...manualWeighment,
      out_images: [jpeg(MAX_IMAGE_BYTES + 1)],
    }).success,
  );

  // detectImageType: identifies JPEG/PNG/WebP from magic bytes, rejects anything else
  const bytes = (...values: (number | string)[]) =>
    new Uint8Array(
      values.flatMap((v) => (typeof v === "string" ? [...v].map((c) => c.charCodeAt(0)) : [v])),
    );
  assert.equal(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0)), "image/jpeg");
  assert.equal(
    detectImageType(bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0)),
    "image/png",
  );
  assert.equal(detectImageType(bytes("RIFF", 0, 0, 0, 0, "WEBP")), "image/webp");
  assert.equal(detectImageType(bytes("RIFF", 0, 0, 0, 0, "WAVE")), null);
  assert.equal(detectImageType(bytes("%PDF-1.7", 0, 0, 0, 0)), null);
  assert.equal(detectImageType(new Uint8Array(0)), null);
  assert.equal(detectImageType(new Uint8Array(12)), null);
  assert.deepEqual(IMAGE_EXTENSIONS, {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  });
});
