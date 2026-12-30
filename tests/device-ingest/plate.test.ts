import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  STATE_CODES,
  correctPlateSchema,
  isValidIndianPlate,
  normalizeVehicleNumber,
  vehicleNumberSchema,
} from "@/device-ingest/plate";

const FORMAT_TEXT = "Invalid Indian vehicle registration number format.";
const LENGTH_TEXT = "Vehicle number must be between 8 and 11 characters.";

function firstError(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.error?.issues[0]?.message;
}

describe("normalizeVehicleNumber", () => {
  it.each([
    ["mh 12 ab 1028", "MH12AB1028"],
    ["  gj-03  ab  1234 ", "GJ03AB1234"],
    ["MH-12-AB-1028", "MH12AB1028"],
  ])("normalizes %j to %s", (input, expected) => {
    expect(normalizeVehicleNumber(input)).toBe(expected);
  });

  it("strips tab, newline and NBSP as whitespace", () => {
    expect(normalizeVehicleNumber("mh\t12\nab 1234\r")).toBe("MH12AB1234");
  });

  it("is idempotent and leaves no whitespace or dash (property)", () => {
    // fc.string() alone emits printable ASCII only, so mix in the characters under test.
    const unit = fc.oneof(
      fc.constantFrom("\t", "\n", "\r", " ", " ", " ", "-"),
      fc.string({ unit: "binary", minLength: 1, maxLength: 1 }),
    );
    fc.assert(
      fc.property(fc.string({ unit }), (s) => {
        const once = normalizeVehicleNumber(s);
        expect(normalizeVehicleNumber(once)).toBe(once);
        expect(once).not.toMatch(/[\s-]/);
      }),
    );
  });
});

describe("isValidIndianPlate", () => {
  it.each([
    "MH12AB1028",
    "GJ03AB1234",
    "DL01A1234",
    "DL1A1234",
    "KA041234",
    "KA05B9999",
    "UP32AB1234",
    "HR26DQ5551",
  ])("accepts %s", (plate) => {
    expect(isValidIndianPlate(plate)).toBe(true);
    expect(vehicleNumberSchema.safeParse(plate).success).toBe(true);
  });

  it.each(["XX12AB1028", "12345", "ABCDE", "ZZ99ZZ9999", "MH12345AB", "22BH1234AA", "DLVAAA1234"])(
    "rejects %s",
    (plate) => {
      expect(isValidIndianPlate(plate)).toBe(false);
      expect(vehicleNumberSchema.safeParse(plate).success).toBe(false);
    },
  );

  it("exposes the 40 migration state codes", () => {
    expect(STATE_CODES).toHaveLength(40);
    expect(STATE_CODES).toContain("MH");
    expect(STATE_CODES).not.toContain("XX");
  });
});

describe("schemas", () => {
  it('parses " mh-12 ab 1234 " to MH12AB1234', () => {
    expect(correctPlateSchema.parse(" mh-12 ab 1234 ")).toBe("MH12AB1234");
    expect(correctPlateSchema.parse("  mh-12 ab 1028 ")).toBe("MH12AB1028");
  });

  it("rejects an unknown state with the byte-exact format text", () => {
    expect(firstError(correctPlateSchema.safeParse("XX12AB1234"))).toBe(FORMAT_TEXT);
    expect(firstError(vehicleNumberSchema.safeParse("XX12AB1234"))).toBe(FORMAT_TEXT);
  });

  it("rejects a valid-format plate that is too short with the byte-exact length text", () => {
    expect(firstError(correctPlateSchema.safeParse("MH1A1"))).toBe(LENGTH_TEXT);
    expect(firstError(correctPlateSchema.safeParse("DL1A123"))).toBe(LENGTH_TEXT);
  });

  it("rejects NO_PLATE_DETECTED and null", () => {
    expect(correctPlateSchema.safeParse("NO_PLATE_DETECTED").success).toBe(false);
    expect(correctPlateSchema.safeParse(null).success).toBe(false);
  });
});
