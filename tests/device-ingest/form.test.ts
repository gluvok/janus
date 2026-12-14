import { describe, expect, it } from "vitest";

import { MAX_WEIGHT, parseEntryForm, postAutomaticEntrySchema } from "@/device-ingest/form";

const NO_PLATE_DETECTED = "NO_PLATE_DETECTED";
const PLATE_FORMAT_TEXT = "Invalid Indian vehicle registration number format.";
const MISSING_WEIGHT_TEXT = "Too small: expected number to be >0";
const NAN_WEIGHT_TEXT = "Invalid input: expected number, received NaN";
const BIG_WEIGHT_TEXT = "Too big: expected number to be <=99999999.99";
const COUNT_TEXT = "Up to 3 photos per reading.";

const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const jpeg = (name = "a.jpg") => new File([JPEG_BYTES], name, { type: "image/jpeg" });

function makeForm(fields: Record<string, string>, files: File[] = []): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  for (const file of files) form.append("images", file);
  return form;
}

describe("postAutomaticEntrySchema", () => {
  it("exposes the migration weight cap", () => {
    expect(MAX_WEIGHT).toBe(99_999_999.99);
  });

  it("keeps key order vehicle_number, weight, images", () => {
    const parsed = postAutomaticEntrySchema.parse({ weight: 5, vehicle_number: "MH12AB1234" });
    expect(Object.keys(parsed)).toEqual(["vehicle_number", "weight", "images"]);
  });

  it("rejects unknown keys", () => {
    const result = postAutomaticEntrySchema.safeParse({ weight: 5, extra: 1 });
    expect(result.success).toBe(false);
  });

  it("defaults images to an empty array", () => {
    expect(postAutomaticEntrySchema.parse({ weight: 5 }).images).toEqual([]);
  });
});

describe("parseEntryForm", () => {
  it("normalizes a lowercase spaced plate", () => {
    const result = parseEntryForm(makeForm({ vehicle_number: "mh 12 ab 1234", weight: "1234.5" }));
    expect(result).toEqual({
      ok: true,
      value: { vehicle_number: "MH12AB1234", weight: 1234.5, images: [] },
    });
  });

  it("returns keys in vehicle_number, weight, images order", () => {
    const result = parseEntryForm(makeForm({ weight: "10", vehicle_number: "MH12AB1234" }));
    expect(result.ok && Object.keys(result.value)).toEqual(["vehicle_number", "weight", "images"]);
  });

  it.each([
    ["missing", {}],
    ["empty", { vehicle_number: "" }],
    ["whitespace", { vehicle_number: "   " }],
  ])("maps a %s plate to NO_PLATE_DETECTED", (_label, plate) => {
    const result = parseEntryForm(makeForm({ ...plate, weight: "10" }));
    expect(result).toEqual({
      ok: true,
      value: { vehicle_number: NO_PLATE_DETECTED, weight: 10, images: [] },
    });
  });

  it("rejects a missing weight with the zod too-small text", () => {
    expect(parseEntryForm(makeForm({ vehicle_number: "MH12AB1234" }))).toEqual({
      ok: false,
      error: MISSING_WEIGHT_TEXT,
    });
  });

  it("rejects a non-numeric weight with the NaN text", () => {
    expect(parseEntryForm(makeForm({ weight: "abc" }))).toEqual({
      ok: false,
      error: NAN_WEIGHT_TEXT,
    });
  });

  it("rejects a weight above the cap with the too-big text", () => {
    expect(parseEntryForm(makeForm({ weight: "1e9" }))).toEqual({
      ok: false,
      error: BIG_WEIGHT_TEXT,
    });
  });

  it("accepts a weight exactly at the cap", () => {
    const result = parseEntryForm(makeForm({ weight: "99999999.99" }));
    expect(result.ok && result.value.weight).toBe(99_999_999.99);
  });

  it("reports the plate text first when plate and weight are both bad", () => {
    expect(parseEntryForm(makeForm({ vehicle_number: "XX12AB1234", weight: "abc" }))).toEqual({
      ok: false,
      error: PLATE_FORMAT_TEXT,
    });
  });

  it("reads images through the images field", () => {
    const result = parseEntryForm(makeForm({ weight: "10" }, [jpeg("a.jpg"), jpeg("b.jpg")]));
    expect(result.ok && result.value.images.map((f) => f.name)).toEqual(["a.jpg", "b.jpg"]);
  });

  it("treats one empty file part as zero images", () => {
    const form = makeForm({ weight: "10" });
    form.append("images", new File([], "", { type: "application/octet-stream" }));
    const result = parseEntryForm(form);
    expect(result.ok && result.value.images).toEqual([]);
  });

  it("rejects more than three images with the count text", () => {
    const files = [jpeg("1.jpg"), jpeg("2.jpg"), jpeg("3.jpg"), jpeg("4.jpg")];
    expect(parseEntryForm(makeForm({ weight: "10" }, files))).toEqual({
      ok: false,
      error: COUNT_TEXT,
    });
  });
});
