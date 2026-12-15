import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Photo } from "@/device-ingest/images";
import type { StoredEntry } from "@/device-ingest/pairing";
import {
  PhotoUploadError,
  removeUnreferencedKeys,
  removeUnreferencedPhotos,
  uploadPhotos,
  type PhotoBucket,
} from "@/device-ingest/photo-store";

const KEY_SHAPE = /^(\d+)\/[\w.-]+$/;
const CLEANUP_LOG = "entries/automatic: cleanup failed";

interface FakeBucket {
  bucket: PhotoBucket;
  puts: { key: string; contentType: string | undefined }[];
  deletes: (string | string[])[];
}

/** Recording R2 fake. Puts listed in `failPuts` (0-based call order) reject; delete can be made to throw. */
function fakeBucket(opts: { failPuts?: number[]; deleteThrows?: boolean } = {}): FakeBucket {
  const puts: FakeBucket["puts"] = [];
  const deletes: FakeBucket["deletes"] = [];
  let putCalls = 0;
  const put = vi.fn(async (key: string, _body: unknown, options?: R2PutOptions) => {
    const call = putCalls++;
    if (opts.failPuts?.includes(call)) throw new Error("put failed");
    const meta = options?.httpMetadata;
    puts.push({ key, contentType: meta instanceof Headers ? undefined : meta?.contentType });
    return null;
  });
  const del = vi.fn(async (keys: string | string[]) => {
    deletes.push(keys);
    if (opts.deleteThrows) throw new Error("delete failed");
  });
  return { bucket: { put, delete: del } as unknown as PhotoBucket, puts, deletes };
}

const photo = (type: Photo["type"]): Photo => ({ bytes: new Uint8Array([1, 2, 3]), type });

const stored = (images: string[]): StoredEntry => ({
  entry_id: 1,
  center_id: 1,
  type: "in",
  weighment_id: null,
  images: JSON.stringify(images),
});

const deletedKeys = (deletes: FakeBucket["deletes"]) => deletes.flat();

afterEach(() => {
  vi.restoreAllMocks();
});

describe("uploadPhotos", () => {
  it("stores each photo under factoryId/<uuid>.<ext> with its validated MIME", async () => {
    const fake = fakeBucket();
    const keys = await uploadPhotos(fake.bucket, 42, [
      photo("image/jpeg"),
      photo("image/png"),
      photo("image/webp"),
    ]);

    expect(keys).toHaveLength(3);
    for (const key of keys) {
      expect(key).toMatch(KEY_SHAPE);
      expect(key.startsWith("42/")).toBe(true);
    }
    expect(keys.map((k) => k.split(".").pop())).toEqual(["jpg", "png", "webp"]);
    expect(new Set(keys).size).toBe(3);
    expect(fake.puts.map((p) => p.contentType)).toEqual(["image/jpeg", "image/png", "image/webp"]);
    expect(fake.puts.map((p) => p.key)).toEqual(keys);
    expect(fake.deletes).toEqual([]);
  });

  it("never uses a client filename in the key", async () => {
    const fake = fakeBucket();
    const named = Object.assign(photo("image/jpeg"), { name: "../evil.jpg" });
    const [key] = await uploadPhotos(fake.bucket, 7, [named]);
    expect(key).toMatch(/^7\/[0-9a-f-]{36}\.jpg$/);
    expect(key).not.toContain("evil");
  });

  it("returns no keys and touches nothing when there are no photos", async () => {
    const fake = fakeBucket();
    await expect(uploadPhotos(fake.bucket, 1, [])).resolves.toEqual([]);
    expect(fake.bucket.put).not.toHaveBeenCalled();
    expect(fake.bucket.delete).not.toHaveBeenCalled();
  });

  it("deletes exactly the 2 uploaded keys and throws when 1 of 3 puts fails", async () => {
    const fake = fakeBucket({ failPuts: [1] });
    await expect(
      uploadPhotos(fake.bucket, 5, [photo("image/jpeg"), photo("image/png"), photo("image/webp")]),
    ).rejects.toBeInstanceOf(PhotoUploadError);

    expect(fake.puts).toHaveLength(2);
    expect(fake.bucket.delete).toHaveBeenCalledTimes(1);
    expect([...deletedKeys(fake.deletes)].sort()).toEqual(fake.puts.map((p) => p.key).sort());
  });

  it("still throws PhotoUploadError when cleanup after a failed put also fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fake = fakeBucket({ failPuts: [0], deleteThrows: true });
    await expect(
      uploadPhotos(fake.bucket, 5, [photo("image/jpeg"), photo("image/png")]),
    ).rejects.toBeInstanceOf(PhotoUploadError);
    expect(log).toHaveBeenCalledWith(CLEANUP_LOG, expect.anything());
  });
});

describe("removeUnreferencedPhotos", () => {
  it("deletes all keys when no stored row references them", async () => {
    const fake = fakeBucket();
    await removeUnreferencedPhotos(fake.bucket, ["1/a.jpg", "1/b.png"], undefined);
    expect(fake.deletes).toEqual([["1/a.jpg", "1/b.png"]]);
  });

  it("never deletes keys referenced by the stored row", async () => {
    const fake = fakeBucket();
    await removeUnreferencedPhotos(fake.bucket, ["1/a.jpg", "1/b.png"], stored(["1/a.jpg"]));
    expect(fake.deletes).toEqual([["1/b.png"]]);
  });

  it("makes no bucket call when every key is referenced", async () => {
    const fake = fakeBucket();
    await removeUnreferencedPhotos(fake.bucket, ["1/a.jpg"], stored(["1/a.jpg"]));
    expect(fake.bucket.delete).not.toHaveBeenCalled();
  });

  it("makes zero bucket calls for an empty key list", async () => {
    const fake = fakeBucket();
    await removeUnreferencedPhotos(fake.bucket, [], undefined);
    await removeUnreferencedPhotos(fake.bucket, [], "unknown");
    expect(fake.bucket.delete).not.toHaveBeenCalled();
    expect(fake.bucket.put).not.toHaveBeenCalled();
  });

  it("deletes nothing and logs when the stored row is unknown", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fake = fakeBucket();
    await expect(
      removeUnreferencedPhotos(fake.bucket, ["1/a.jpg"], "unknown"),
    ).resolves.toBeUndefined();
    expect(fake.bucket.delete).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(CLEANUP_LOG, expect.anything());
  });

  it("deletes nothing and logs when the stored images are not a JSON key list", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fake = fakeBucket();
    const broken = { ...stored([]), images: "not json" };
    await removeUnreferencedPhotos(fake.bucket, ["1/a.jpg"], broken);
    expect(fake.bucket.delete).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(CLEANUP_LOG, expect.anything());
  });

  it("logs and does not throw when delete throws", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fake = fakeBucket({ deleteThrows: true });
    await expect(
      removeUnreferencedPhotos(fake.bucket, ["1/a.jpg"], undefined),
    ).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith(CLEANUP_LOG, expect.anything());
  });

  it("property: deleted ∩ referenced = ∅", async () => {
    const key = fc.stringMatching(/^[1-9]\d{0,3}\/[a-z0-9]{1,8}\.(jpg|png|webp)$/);
    // referenced = some offered keys plus unrelated ones, so the property sees real overlap.
    const keysAndReferenced = fc
      .uniqueArray(key, { maxLength: 6 })
      .chain((keys) =>
        fc.tuple(fc.constant(keys), fc.subarray(keys), fc.uniqueArray(key, { maxLength: 3 })),
      );
    let overlapRuns = 0;
    await fc.assert(
      fc.asyncProperty(keysAndReferenced, async ([keys, picked, extra]) => {
        const referenced = [...picked, ...extra];
        if (keys.some((k) => referenced.includes(k))) overlapRuns++;
        const fake = fakeBucket();
        await removeUnreferencedPhotos(fake.bucket, keys, stored(referenced));
        const deleted = deletedKeys(fake.deletes);
        expect(deleted.filter((k) => referenced.includes(k))).toEqual([]);
        expect([...deleted].sort()).toEqual(keys.filter((k) => !referenced.includes(k)).sort());
      }),
    );
    expect(overlapRuns).toBeGreaterThan(0);
  });
});

describe("custom cleanup log tag", () => {
  const TAG = "weighments/manual: cleanup failed";

  it("removeUnreferencedPhotos logs under the given tag when delete throws", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fake = fakeBucket({ deleteThrows: true });
    await removeUnreferencedPhotos(fake.bucket, ["1/a.jpg"], undefined, TAG);
    expect(log).toHaveBeenCalledWith(TAG, expect.anything());
    expect(log).not.toHaveBeenCalledWith(CLEANUP_LOG, expect.anything());
  });

  it("removeUnreferencedKeys deletes nothing and logs the tag when references are unknown", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fake = fakeBucket();
    await removeUnreferencedKeys(fake.bucket, ["1/a.jpg"], null, TAG);
    expect(fake.bucket.delete).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(TAG, { keys: ["1/a.jpg"], reason: "stored entry unknown" });
  });

  it("removeUnreferencedKeys logs the tag and does not throw when delete throws", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fake = fakeBucket({ deleteThrows: true });
    await expect(
      removeUnreferencedKeys(fake.bucket, ["1/a.jpg", "1/b.png"], new Set(["1/a.jpg"]), TAG),
    ).resolves.toBeUndefined();
    expect(fake.deletes).toEqual([["1/b.png"]]);
    expect(log).toHaveBeenCalledWith(TAG, expect.objectContaining({ keys: ["1/b.png"] }));
  });
});

describe("removeUnreferencedKeys", () => {
  it("property: deleted ∩ referenced = ∅", async () => {
    const key = fc.stringMatching(/^[1-9]\d{0,3}\/[a-z0-9]{1,8}\.(jpg|png|webp)$/);
    const keysAndReferenced = fc
      .uniqueArray(key, { maxLength: 6 })
      .chain((keys) =>
        fc.tuple(fc.constant(keys), fc.subarray(keys), fc.uniqueArray(key, { maxLength: 3 })),
      );
    let overlapRuns = 0;
    await fc.assert(
      fc.asyncProperty(keysAndReferenced, async ([keys, picked, extra]) => {
        const referenced = new Set([...picked, ...extra]);
        if (keys.some((k) => referenced.has(k))) overlapRuns++;
        const fake = fakeBucket();
        await removeUnreferencedKeys(fake.bucket, keys, referenced, "test: cleanup failed");
        const deleted = deletedKeys(fake.deletes);
        expect(deleted.filter((k) => referenced.has(k))).toEqual([]);
        expect([...deleted].sort()).toEqual(keys.filter((k) => !referenced.has(k)).sort());
      }),
    );
    expect(overlapRuns).toBeGreaterThan(0);
  });
});
