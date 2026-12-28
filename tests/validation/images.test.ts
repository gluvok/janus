import { expect, test } from "vitest";
import { manualWeighment, jpeg } from "./fixtures.ts";
import {
  detectImageType,
  IMAGE_EXTENSIONS,
  imageFilesSchema,
  MAX_IMAGE_BYTES,
} from "../../lib/validation/images.ts";
import { createManualWeighmentSchema } from "../../lib/schemas/weighments/index.ts";

test("imageFilesSchema takes up to 3 images of at most 1 MB each", () => {
  expect(imageFilesSchema.safeParse([jpeg(MAX_IMAGE_BYTES)]).success).toBe(true);
  expect(imageFilesSchema.safeParse([jpeg(MAX_IMAGE_BYTES + 1)]).success).toBe(false);
  expect(imageFilesSchema.safeParse([jpeg(10), jpeg(10), jpeg(10), jpeg(10)]).success).toBe(false);
  expect(
    imageFilesSchema.safeParse([new File(["x"], "a.pdf", { type: "application/pdf" })]).success,
  ).toBe(false);
  expect(
    createManualWeighmentSchema.safeParse({
      ...manualWeighment,
      out_images: [jpeg(MAX_IMAGE_BYTES + 1)],
    }).success,
  ).toBe(false);
});

test("detectImageType identifies JPEG, PNG and WebP from magic bytes, and nothing else", () => {
  const bytes = (...values: (number | string)[]) =>
    new Uint8Array(
      values.flatMap((v) => (typeof v === "string" ? [...v].map((c) => c.charCodeAt(0)) : [v])),
    );
  expect(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0))).toBe("image/jpeg");
  expect(detectImageType(bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0))).toBe("image/png");
  expect(detectImageType(bytes("RIFF", 0, 0, 0, 0, "WEBP"))).toBe("image/webp");
  expect(detectImageType(bytes("RIFF", 0, 0, 0, 0, "WAVE"))).toBeNull();
  expect(detectImageType(bytes("%PDF-1.7", 0, 0, 0, 0))).toBeNull();
  expect(detectImageType(new Uint8Array(0))).toBeNull();
  expect(detectImageType(new Uint8Array(12))).toBeNull();
  expect(IMAGE_EXTENSIONS).toEqual({
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  });
});
