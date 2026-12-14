import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  ALLOWED_IMAGE_TYPES,
  detectImageType,
  getFormFiles,
  IMAGE_EXTENSIONS,
  IMAGE_SIGNATURE_BYTES,
  imageFilesSchema,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_READING,
  readPhotos,
  type AllowedImageType,
} from "@/device-ingest/images";

const COUNT_TEXT = "Up to 3 photos per reading.";
const SIZE_TEXT = "Each photo must be 1 MB or smaller.";
const TYPE_TEXT = "Photos must be JPEG, WebP, or PNG.";
const MISMATCH_TEXT = "Photo content does not match its file type.";

const bytes = (...values: (number | string)[]) =>
  new Uint8Array(
    values.flatMap((v) => (typeof v === "string" ? [...v].map((c) => c.charCodeAt(0)) : [v])),
  );

const SIGNATURES: Record<AllowedImageType, Uint8Array> = {
  "image/jpeg": bytes(0xff, 0xd8, 0xff),
  "image/png": bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a),
  // WebP: "RIFF" + 4 size bytes + "WEBP"
  "image/webp": bytes("RIFF", 0, 0, 0, 0, "WEBP"),
};

const jpeg = (size: number, type = "image/jpeg") =>
  new File([new Uint8Array(size)], "a.jpg", { type });

const firstMessage = (files: File[]) => {
  const result = imageFilesSchema.safeParse(files);
  return result.success ? null : result.error.issues[0]?.message;
};

describe("constants", () => {
  it("match the migration contract", () => {
    expect(MAX_IMAGE_BYTES).toBe(1_000_000);
    expect(MAX_IMAGES_PER_READING).toBe(3);
    expect(ALLOWED_IMAGE_TYPES).toEqual(["image/jpeg", "image/webp", "image/png"]);
    expect(IMAGE_EXTENSIONS).toEqual({
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    });
    expect(IMAGE_SIGNATURE_BYTES).toBe(12);
  });
});

describe("imageFilesSchema", () => {
  it("accepts 3 files of exactly 1,000,000 bytes", () => {
    const files = [jpeg(MAX_IMAGE_BYTES), jpeg(MAX_IMAGE_BYTES), jpeg(MAX_IMAGE_BYTES)];
    expect(imageFilesSchema.safeParse(files).success).toBe(true);
  });

  it("accepts an empty list", () => {
    expect(imageFilesSchema.safeParse([]).success).toBe(true);
  });

  it("rejects 4 files with the count text", () => {
    expect(firstMessage([jpeg(10), jpeg(10), jpeg(10), jpeg(10)])).toBe(COUNT_TEXT);
  });

  it("rejects 1,000,001 bytes with the size text", () => {
    expect(firstMessage([jpeg(MAX_IMAGE_BYTES + 1)])).toBe(SIZE_TEXT);
  });

  it("rejects image/gif with the type text", () => {
    expect(firstMessage([jpeg(10, "image/gif")])).toBe(TYPE_TEXT);
  });

  it("rejects application/pdf with the type text", () => {
    expect(firstMessage([new File(["x"], "a.pdf", { type: "application/pdf" })])).toBe(TYPE_TEXT);
  });
});

describe("detectImageType", () => {
  it("identifies JPEG, PNG and WebP", () => {
    expect(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0))).toBe("image/jpeg");
    expect(detectImageType(bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0))).toBe(
      "image/png",
    );
    expect(detectImageType(bytes("RIFF", 0, 0, 0, 0, "WEBP"))).toBe("image/webp");
  });

  it("rejects non-image content", () => {
    expect(detectImageType(bytes("RIFF", 0, 0, 0, 0, "WAVE"))).toBeNull();
    expect(detectImageType(bytes("%PDF-1.7", 0, 0, 0, 0))).toBeNull();
    expect(detectImageType(new Uint8Array(0))).toBeNull();
    expect(detectImageType(new Uint8Array(12))).toBeNull();
  });

  it("rejects truncated signatures", () => {
    expect(detectImageType(bytes(0xff, 0xd8))).toBeNull();
    expect(detectImageType(bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a))).toBeNull();
    expect(detectImageType(bytes("RIFF", 0, 0, 0, 0, "WEB"))).toBeNull();
  });

  it("property: signature followed by random bytes detects its type", () => {
    // WebP carries 4 free size bytes between "RIFF" and "WEBP", so its tail follows them.
    fc.assert(
      fc.property(
        fc.constantFrom(...ALLOWED_IMAGE_TYPES),
        fc.uint8Array({ maxLength: 64 }),
        (type, tail) => {
          const input = new Uint8Array([...SIGNATURES[type], ...tail]);
          expect(detectImageType(input)).toBe(type);
        },
      ),
    );
  });

  it("property: WebP size bytes are free", () => {
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 4, maxLength: 4 }), (size) => {
        const input = new Uint8Array([...bytes("RIFF"), ...size, ...bytes("WEBP")]);
        expect(detectImageType(input)).toBe("image/webp");
      }),
    );
  });

  it("property: random bytes not starting with 0xFF, 0x89 or 'R' give null", () => {
    const leading = fc.integer({ min: 0, max: 255 }).filter((b) => ![0xff, 0x89, 0x52].includes(b));
    fc.assert(
      fc.property(leading, fc.uint8Array({ maxLength: 64 }), (first, tail) => {
        expect(detectImageType(new Uint8Array([first, ...tail]))).toBeNull();
      }),
    );
  });
});

describe("getFormFiles", () => {
  it("returns non-empty files and drops size-0 files", () => {
    const form = new FormData();
    const real = new File(["abc"], "a.jpg", { type: "image/jpeg" });
    form.append("images", real);
    form.append("images", new File([], "empty.jpg", { type: "image/jpeg" }));
    const files = getFormFiles(form, "images");
    expect(files).toHaveLength(1);
    expect(files[0]?.size).toBe(3);
  });

  it("drops non-File entries such as strings", () => {
    const form = new FormData();
    form.append("images", "not a file");
    form.append("images", new File(["abc"], "a.jpg", { type: "image/jpeg" }));
    expect(getFormFiles(form, "images")).toHaveLength(1);
  });

  it("reads only the named field and returns [] when absent", () => {
    const form = new FormData();
    form.append("other", new File(["abc"], "a.jpg", { type: "image/jpeg" }));
    expect(getFormFiles(form, "images")).toEqual([]);
  });
});

describe("readPhotos", () => {
  const file = (body: Uint8Array<ArrayBuffer>, type: string) => new File([body], "p", { type });

  it("returns bytes and type for matching files", async () => {
    const jpegBody = new Uint8Array([...SIGNATURES["image/jpeg"], 1, 2, 3]);
    const pngBody = new Uint8Array([...SIGNATURES["image/png"], 4, 5]);
    const result = await readPhotos([file(jpegBody, "image/jpeg"), file(pngBody, "image/png")]);
    expect(result).toEqual({
      ok: true,
      photos: [
        { bytes: jpegBody, type: "image/jpeg" },
        { bytes: pngBody, type: "image/png" },
      ],
    });
  });

  it("returns ok with no photos for an empty list", async () => {
    expect(await readPhotos([])).toEqual({ ok: true, photos: [] });
  });

  it("returns the mismatch text for a PNG body declared image/jpeg", async () => {
    const pngBody = new Uint8Array([...SIGNATURES["image/png"], 0, 0]);
    expect(await readPhotos([file(pngBody, "image/jpeg")])).toEqual({
      ok: false,
      error: MISMATCH_TEXT,
    });
  });

  it("checks every file: a bad last file fails the whole call", async () => {
    const good = new Uint8Array([...SIGNATURES["image/jpeg"], 1]);
    const bad = new Uint8Array([...SIGNATURES["image/png"], 1]);
    const result = await readPhotos([
      file(good, "image/jpeg"),
      file(good, "image/jpeg"),
      file(bad, "image/webp"),
    ]);
    expect(result).toEqual({ ok: false, error: MISMATCH_TEXT });
  });

  it("returns the first schema error before reading bodies", async () => {
    expect(await readPhotos([jpeg(MAX_IMAGE_BYTES + 1)])).toEqual({ ok: false, error: SIZE_TEXT });
    expect(await readPhotos([jpeg(1), jpeg(1), jpeg(1), jpeg(1)])).toEqual({
      ok: false,
      error: COUNT_TEXT,
    });
    expect(await readPhotos([jpeg(10, "image/gif")])).toEqual({ ok: false, error: TYPE_TEXT });
  });
});
