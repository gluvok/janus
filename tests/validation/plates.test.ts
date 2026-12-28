import { expect, test } from "vitest";
import {
  correctPlateSchema,
  isValidIndianPlate,
  normalizeVehicleNumber,
  vehicleNumberSchema,
} from "../../lib/validation/helpers.ts";
import { NO_PLATE_DETECTED } from "../../lib/schemas/entries/index.ts";

test("normalizeVehicleNumber drops spaces and dashes and upper-cases", () => {
  expect(normalizeVehicleNumber("mh 12 ab 1028")).toBe("MH12AB1028");
  expect(normalizeVehicleNumber("  gj-03  ab  1234 ")).toBe("GJ03AB1234");
  expect(normalizeVehicleNumber("MH-12-AB-1028")).toBe("MH12AB1028");
});

test("commercial plates are valid; unknown states and BH or VA series are not", () => {
  const validPlates = [
    "MH12AB1028",
    "GJ03AB1234",
    "DL01A1234",
    "DL1A1234",
    "KA041234",
    "KA05B9999",
    "UP32AB1234",
    "HR26DQ5551",
  ];

  for (const plate of validPlates) {
    expect(isValidIndianPlate(plate), `Expected ${plate} to be valid`).toBe(true);
    const parsed = vehicleNumberSchema.safeParse(plate);
    expect(parsed.success, `Expected zod schema to pass for ${plate}`).toBe(true);
  }

  const invalidPlates = [
    "XX12AB1028", // Invalid state code XX
    "12345", // Just numbers
    "ABCDE", // Just letters
    "ZZ99ZZ9999", // ZZ is not in STATE_CODES
    "MH12345AB", // Invalid structure
    "22BH1234AA", // BH series is non-commercial
    "DLVAAA1234", // Vintage VA series is non-commercial
  ];

  for (const plate of invalidPlates) {
    expect(isValidIndianPlate(plate), `Expected ${plate} to be invalid`).toBe(false);
    const parsed = vehicleNumberSchema.safeParse(plate);
    expect(parsed.success, `Expected zod schema to fail for ${plate}`).toBe(false);
  }
});

test("correctPlateSchema normalizes and enforces 8-11 characters", () => {
  expect(correctPlateSchema.parse("  mh-12 ab 1028 ")).toBe("MH12AB1028");
  expect(correctPlateSchema.safeParse("DL1A123").success).toBe(false); // 7 chars (< 8)
  expect(correctPlateSchema.safeParse(NO_PLATE_DETECTED).success).toBe(false);
  expect(correctPlateSchema.safeParse(null).success).toBe(false);
});
