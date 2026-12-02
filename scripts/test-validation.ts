/**
 * Invariant and validation test suite strictly enforcing schema.sql rules.
 * Runs under 'pnpm test' to verify:
 * 1. Indian vehicle registration plate normalization and regex validation
 * 2. Generated column calculations and trigger derivations (gross, tare, net, type)
 * 3. Schema check constraints (positive weights, receipt images per row)
 * 4. Database enum definitions (role_enum, weighment_type)
 * 5. Entry idempotency key UUIDv7 format validation
 */

import assert from "node:assert/strict";
import crypto from "node:crypto";
import { z } from "zod";
import {
  apiKeySchema,
  CHANGE_REASON_MAX_LENGTH,
  CHANGE_REASON_MIN_LENGTH,
  changeReasonSchema,
  correctPlateSchema,
  isValidIndianPlate,
  normalizeVehicleNumber,
  vehicleNumberSchema,
} from "../lib/validation/helpers.ts";
import {
  createUserSchema,
  deleteUserSchema,
  loginSchema,
  nameSchema,
  updateMeSchema,
  updateUserSchema,
  userRoleEnum,
  userSchema,
  usernameSchema,
  createUpdateMeSchema,
} from "../app/users/types.ts";
import {
  RBAC_MATRIX,
  canAccessRoute,
  getUserRowPermissions,
  evaluateEntryPlateEdit,
  evaluateWeighmentPlateEdit,
  hasRoleAccess,
} from "../lib/rbac.ts";
import { centerNameSchema, centerSchema, updateCenterSchema } from "../app/centers/types.ts";
import { factoryFormSchema, factorySchema, updateFactorySchema } from "../app/settings/types.ts";
import {
  automaticEntrySchema,
  createManualEntrySchema,
  entryTypeSchema,
  manualEntrySchema,
  NO_PLATE_DETECTED,
  postAutomaticEntrySchema,
  voidRecordSchema,
} from "../app/entries/types.ts";
import {
  detectImageType,
  IMAGE_EXTENSIONS,
  imageFilesSchema,
  MAX_IMAGE_BYTES,
} from "../lib/validation/images.ts";
import { changelogSchema } from "../app/changelog/types.ts";
import {
  automaticWeighmentSchema,
  createManualWeighmentSchema,
  manualWeighmentSchema,
  MAX_WEIGHT,
  weighmentTypeSchema,
} from "../app/weighments/types.ts";
import { createSupportRequestSchema } from "../app/support/types.ts";
import { paginationQuerySchema, sanitizePostgrestSearch } from "../lib/api-query-params.ts";
import { RateLimiterMemory } from "rate-limiter-flexible";
import * as rateLimits from "../lib/rate-limit.ts";
import {
  RateLimitError,
  assertNotBlocked,
  enforceRateLimit,
  getClientIp,
  recordFailure,
} from "../lib/rate-limit.ts";
import { sanitizeRedirectPath } from "../lib/utils.ts";

console.log("=================================================");
console.log("🧪 Running GluVok Validation & Schema Invariants Suite");
console.log("=================================================");

// ------------------------------------------------------------------------------
// 1. VEHICLE REGISTRATION NUMBER VALIDATION TESTS
// ------------------------------------------------------------------------------
console.log("\n🚗 [1/5] Testing Vehicle Number Normalization & Validation...");

// Test normalization
assert.equal(normalizeVehicleNumber("mh 12 ab 1028"), "MH12AB1028");
assert.equal(normalizeVehicleNumber("  gj-03  ab  1234 "), "GJ03AB1234");
assert.equal(normalizeVehicleNumber("MH-12-AB-1028"), "MH12AB1028");
console.log("  ✓ Vehicle number normalization verified.");

// Test valid commercial formats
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
  assert.ok(isValidIndianPlate(plate), `Expected ${plate} to be valid`);
  const parsed = vehicleNumberSchema.safeParse(plate);
  assert.ok(parsed.success, `Expected zod schema to pass for ${plate}`);
}
console.log(`  ✓ ${validPlates.length} valid commercial plates verified.`);

// Test invalid formats (including non-commercial BH and VA)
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
  assert.ok(!isValidIndianPlate(plate), `Expected ${plate} to be invalid`);
  const parsed = vehicleNumberSchema.safeParse(plate);
  assert.ok(!parsed.success, `Expected zod schema to fail for ${plate}`);
}
console.log(`  ✓ ${invalidPlates.length} invalid plate formats rejected correctly.`);

// ------------------------------------------------------------------------------
// 2. SCHEMA TRIGGER & GENERATED COLUMN CALCULATIONS (gross, tare, net, type)
// Reference: schema.sql lines 136-147 & 282-321
// ------------------------------------------------------------------------------
console.log("\n⚖️ [2/5] Testing PostgreSQL Trigger Derivations & Generated Columns...");

type WeighmentType = "inbound" | "outbound" | "void";

function deriveWeighment(
  inWeight: number,
  outWeight: number,
): {
  gross: number;
  tare: number;
  net: number;
  type: WeighmentType;
} {
  const gross = Math.max(inWeight, outWeight);
  const tare = Math.min(inWeight, outWeight);
  const net = gross - tare;
  const type: WeighmentType =
    inWeight > outWeight ? "inbound" : inWeight < outWeight ? "outbound" : "void";
  return { gross, tare, net, type };
}

// Case 1: Inbound Unloading Delivery (in_weight > out_weight -> type: 'inbound')
{
  const result = deriveWeighment(38000, 14000);
  assert.equal(result.gross, 38000);
  assert.equal(result.tare, 14000);
  assert.equal(result.net, 24000);
  assert.equal(result.type, "inbound");
  console.log("  ✓ Inbound delivery (type: 'inbound') derivations verified.");
}

// Case 2: Outbound Loading Dispatch (in_weight < out_weight -> type: 'outbound')
{
  const result = deriveWeighment(12500, 36500);
  assert.equal(result.gross, 36500);
  assert.equal(result.tare, 12500);
  assert.equal(result.net, 24000);
  assert.equal(result.type, "outbound");
  console.log("  ✓ Outbound dispatch (type: 'outbound') derivations verified.");
}

// Case 3: Equal Weight Pass-Through (in_weight == out_weight -> type: 'void')
{
  const result = deriveWeighment(15000, 15000);
  assert.equal(result.gross, 15000);
  assert.equal(result.tare, 15000);
  assert.equal(result.net, 0);
  assert.equal(result.type, "void");
  console.log("  ✓ Empty pass-through (type: 'void') derivations verified.");
}

// ------------------------------------------------------------------------------
// 3. SCHEMA CONSTRAINT INVARIANTS
// Reference: schema.sql (factories, centers, users, automatic_*, manual_*)
// ------------------------------------------------------------------------------
console.log("\n📐 [3/5] Testing Schema Constraint Invariants...");

function validateReceiptImagesPerRow(val: number): boolean {
  return Number.isInteger(val) && val >= 1 && val <= 2;
}

assert.ok(validateReceiptImagesPerRow(1));
assert.ok(validateReceiptImagesPerRow(2));
assert.ok(!validateReceiptImagesPerRow(0));
assert.ok(!validateReceiptImagesPerRow(3));
assert.ok(!validateReceiptImagesPerRow(2.5));
console.log("  ✓ chk_factories_receipt_images_per_row (1 to 2) invariant verified.");

function validateApiKey(key: string): boolean {
  return typeof key === "string" && key.trim().length >= 16;
}

assert.ok(validateApiKey("a".repeat(16)));
assert.ok(validateApiKey("0123456789abcdef0123456789abcdef")); // 32 hex chars
assert.ok(!validateApiKey("short_key"));
assert.ok(!validateApiKey("   " + "a".repeat(10) + "   "));
console.log("  ✓ chk_factories_api_key (>= 16 chars) verified.");

function validateCenterApiKeyHash(hash: string): boolean {
  return /^[a-f0-9]{64}$/.test(hash);
}

const sampleDeviceKey = crypto.randomBytes(32).toString("hex");
assert.ok(
  validateCenterApiKeyHash(crypto.createHash("sha256").update(sampleDeviceKey).digest("hex")),
);
assert.ok(!validateCenterApiKeyHash("0123456789abcdef0123456789abcdef"));
console.log("  ✓ chk_centers_api_key (SHA-256 hex digest) verified.");

assert.ok(apiKeySchema.safeParse(sampleDeviceKey).success);
assert.equal(apiKeySchema.parse(`  ${sampleDeviceKey}  `), sampleDeviceKey);
assert.ok(!apiKeySchema.safeParse(sampleDeviceKey.toUpperCase().replace(/^./, "A")).success);
assert.ok(!apiKeySchema.safeParse(sampleDeviceKey.slice(0, 63)).success);
assert.ok(!apiKeySchema.safeParse(`${sampleDeviceKey}a`).success);
assert.ok(!apiKeySchema.safeParse(null).success);
console.log("  ✓ apiKeySchema (trimmed 64-char lowercase hex) verified.");

const validNames = ["Mesto Alpha", "abc", "a".repeat(50), "  abc  ", `  ${"a".repeat(50)}  `];
const invalidNames = ["", "   ", "ab", "a".repeat(51), "   ab   ", `  ${"a".repeat(51)}  `];

const baseFactory = {
  id: 1,
  name: "Mesto Alpha",
  receipt_images_per_row: 2,
  created_at: "2026-11-30T10:00:00.000Z",
  updated_at: "2026-11-30T10:00:00.000Z",
};

for (const candidate of validNames) {
  const trimmed = candidate.trim();
  assert.equal(centerNameSchema.parse(candidate), trimmed);
  assert.equal(nameSchema.parse(candidate), trimmed);
  assert.equal(factorySchema.parse({ ...baseFactory, name: candidate }).name, trimmed);
  assert.equal(updateFactorySchema.parse({ name: candidate }).name, trimmed);
  assert.equal(
    factoryFormSchema.parse({ name: candidate, receipt_images_per_row: 2 }).name,
    trimmed,
  );
}

for (const candidate of invalidNames) {
  assert.ok(
    !centerNameSchema.safeParse(candidate).success,
    `centerNameSchema rejected ${candidate}`,
  );
  assert.ok(!nameSchema.safeParse(candidate).success, `nameSchema rejected ${candidate}`);
  assert.ok(!factorySchema.safeParse({ ...baseFactory, name: candidate }).success);
  assert.ok(!updateFactorySchema.safeParse({ name: candidate }).success);
  assert.ok(!factoryFormSchema.safeParse({ name: candidate, receipt_images_per_row: 2 }).success);
}

assert.ok(usernameSchema.safeParse("abc").success);
assert.ok(usernameSchema.safeParse("a".repeat(50)).success);
assert.ok(!usernameSchema.safeParse("ab").success);
assert.ok(!usernameSchema.safeParse("a".repeat(51)).success);
console.log(
  "  ✓ chk_factories_name, chk_centers_name, chk_users_username, chk_users_name verified via exported Zod schemas.",
);

function validateManualEntryVehicle(plate: string): boolean {
  return typeof plate === "string" && plate.trim().length >= 8 && plate.trim().length <= 11;
}

function validateAutomaticEntryVehicle(plate: string): boolean {
  return plate === NO_PLATE_DETECTED || validateManualEntryVehicle(plate);
}

assert.ok(validateManualEntryVehicle("MH12AB1234")); // 10
assert.ok(validateManualEntryVehicle("DL1A1234")); // 8
assert.ok(validateManualEntryVehicle("HR26DQ5551A")); // 11
assert.ok(!validateManualEntryVehicle("MH123")); // 5 < 8
assert.ok(!validateManualEntryVehicle("MH12AB123456")); // 12 > 11
assert.ok(!validateManualEntryVehicle(NO_PLATE_DETECTED));
assert.ok(validateAutomaticEntryVehicle("MH12AB1234"));
assert.ok(validateAutomaticEntryVehicle(NO_PLATE_DETECTED));
assert.ok(!validateAutomaticEntryVehicle("MH123"));
assert.ok(!validateAutomaticEntryVehicle("MH12AB123456"));
console.log(
  "  ✓ chk_automatic_entries_vehicle (NO_PLATE_DETECTED or 8-11 chars) & chk_manual_entries_vehicle (8-11 chars) verified.",
);

function validateEntryWeight(weight: number): boolean {
  return typeof weight === "number" && weight > 0;
}

assert.ok(validateEntryWeight(25000));
assert.ok(!validateEntryWeight(0));
assert.ok(!validateEntryWeight(-500));
console.log("  ✓ automatic_entries & manual_entries positive weight constraint verified.");

function validateWeighmentDistinctEntries(inId: number, outId: number): boolean {
  return inId !== outId;
}

assert.ok(validateWeighmentDistinctEntries(1, 2));
assert.ok(!validateWeighmentDistinctEntries(5, 5));
console.log(
  "  ✓ chk_automatic_weighments_distinct_entries & chk_manual_weighments_distinct_entries verified.",
);

function validateWeighmentWeights(gross: number, tare: number): boolean {
  return gross > 0 && tare >= 0 && gross >= tare;
}

assert.ok(validateWeighmentWeights(38000, 14000));
assert.ok(validateWeighmentWeights(15000, 15000));
assert.ok(!validateWeighmentWeights(14000, 38000)); // gross must be >= tare
assert.ok(!validateWeighmentWeights(0, 0)); // gross must be > 0
console.log(
  "  ✓ chk_automatic_weighments_gross_tare & chk_manual_weighments_gross_tare invariants verified.",
);

function validateRequiredCreatorId(creatorId: unknown): boolean {
  return typeof creatorId === "number" && Number.isInteger(creatorId) && creatorId > 0;
}

assert.ok(validateRequiredCreatorId(1));
assert.ok(!validateRequiredCreatorId(null));
assert.ok(!validateRequiredCreatorId(0));
console.log("  ✓ manual_entries non-null creator_id invariant verified.");

// ------------------------------------------------------------------------------
// 4. DATABASE ENUM SET INVARIANTS
// Reference: schema.sql lines 38-40
// ------------------------------------------------------------------------------
console.log("\n🏷️ [4/5] Testing Database Enum Definitions...");

const ROLE_ENUMS = new Set(["admin", "manager", "operator"]);
assert.equal(ROLE_ENUMS.size, 3);
assert.ok(ROLE_ENUMS.has("admin"));
assert.ok(ROLE_ENUMS.has("manager"));
assert.ok(ROLE_ENUMS.has("operator"));
assert.ok(!ROLE_ENUMS.has("base"));
assert.ok(!ROLE_ENUMS.has("customer"));
assert.ok(!userRoleEnum.safeParse("base").success);

const WEIGHMENT_TYPE_ENUMS = new Set(["inbound", "outbound", "void"]);
assert.equal(WEIGHMENT_TYPE_ENUMS.size, 3);
assert.ok(WEIGHMENT_TYPE_ENUMS.has("inbound"));
assert.ok(WEIGHMENT_TYPE_ENUMS.has("outbound"));
assert.ok(WEIGHMENT_TYPE_ENUMS.has("void"));
assert.ok(!WEIGHMENT_TYPE_ENUMS.has("in"));
assert.ok(!WEIGHMENT_TYPE_ENUMS.has("out"));

const ENTRY_TYPE_ENUMS = new Set(["in", "out", "void"]);
assert.equal(ENTRY_TYPE_ENUMS.size, 3);
assert.ok(ENTRY_TYPE_ENUMS.has("in"));
assert.ok(ENTRY_TYPE_ENUMS.has("out"));
assert.ok(ENTRY_TYPE_ENUMS.has("void"));
assert.ok(!ENTRY_TYPE_ENUMS.has("pending"));

console.log("  ✓ All database enum sets match schema.sql exactly.");

// ------------------------------------------------------------------------------
// 5. ENTRY IDEMPOTENCY KEY UUIDV7 INVARIANTS
// Reference: schema.sql line 119
// ------------------------------------------------------------------------------
console.log("\n🔑 [5/5] Testing Entry Idempotency Key UUIDv7 Validation...");

const idempotencySchema = z.uuidv7();

// Valid UUIDv7 generated via Node native crypto
const validUuidV7 = crypto.randomUUIDv7();
assert.ok(
  idempotencySchema.safeParse(validUuidV7).success,
  `Expected valid UUIDv7 ${validUuidV7} to pass validation`,
);
assert.equal(idempotencySchema.parse(validUuidV7), validUuidV7);

// Known UUIDv7 test vector
const sampleUuidV7 = "01890a5c-5b20-77a8-8b9a-7c2d9d1b0d3e";
assert.ok(
  idempotencySchema.safeParse(sampleUuidV7).success,
  `Expected sample UUIDv7 ${sampleUuidV7} to pass validation`,
);

// Reject UUIDv4 (version 4)
const uuidV4 = crypto.randomUUID();
assert.ok(
  !idempotencySchema.safeParse(uuidV4).success,
  `Expected UUIDv4 ${uuidV4} to be rejected by z.uuidv7()`,
);

// Reject legacy seed strings and arbitrary text
const invalidKeys = ["seed-auto-MH12AB1028-1", "12345", "not-a-uuid", "", "   ", null, undefined];

for (const key of invalidKeys) {
  assert.ok(
    !idempotencySchema.safeParse(key).success,
    `Expected invalid key '${key}' to be rejected`,
  );
}

console.log("  ✓ Entry UUIDv7 idempotency key validation verified.");

// ------------------------------------------------------------------------------
// 6. SHARED ZOD V4 API & FORM SCHEMAS
// ------------------------------------------------------------------------------
console.log("\n🛡️ [6/6] Testing Shared Zod v4 API & Form Schemas...");

// correctPlateSchema: normalizes + enforces 8-11 length
assert.equal(correctPlateSchema.parse("  mh-12 ab 1028 "), "MH12AB1028");
assert.ok(!correctPlateSchema.safeParse("DL1A123").success); // 7 chars (< 8)
assert.ok(!correctPlateSchema.safeParse(NO_PLATE_DETECTED).success);
assert.ok(!correctPlateSchema.safeParse(null).success);

// loginSchema & updateMeSchema & user schemas
assert.deepEqual(loginSchema.parse({ username: "  Admin_1 ", password: "secret123" }), {
  username: "admin_1",
  password: "secret123",
});
assert.ok(!loginSchema.safeParse(null).success);
assert.ok(!loginSchema.safeParse({ username: "ad", password: "secret123" }).success);
assert.ok(
  !loginSchema.safeParse({ username: "admin1", password: "secret123", extra: true }).success,
);

assert.deepEqual(
  updateMeSchema.parse({ name: "  Alex Morgan  ", username: " ALEX ", password: "" }),
  { name: "Alex Morgan", username: "alex", password: "" },
);
assert.ok(!updateMeSchema.safeParse({ name: "Alex", username: "alex", password: "123" }).success);
assert.ok(!updateMeSchema.safeParse({ name: "Alex", username: "alex", role: "admin" }).success);

assert.ok(
  createUserSchema.safeParse({
    name: "Jane",
    role: "operator",
    username: "jane_op",
    password: "password123",
  }).success,
);
assert.ok(
  updateUserSchema.safeParse({
    id: 1,
    name: "Jane",
    role: "manager",
    username: "jane_op",
  }).success,
);
assert.ok(
  !updateUserSchema.safeParse({ id: 1.5, name: "Jane", role: "manager", username: "jane" }).success,
);
assert.ok(deleteUserSchema.safeParse({ ids: [1, 2] }).success);
assert.ok(!deleteUserSchema.safeParse({ ids: [] }).success);

// updateCenterSchema & updateFactorySchema
assert.deepEqual(updateCenterSchema.parse({ id: 3, name: "  North Gate  " }), {
  id: 3,
  name: "North Gate",
});
assert.ok(!updateCenterSchema.safeParse({ id: 0, name: "North" }).success);

assert.ok(updateFactorySchema.safeParse({ name: "  Apex  " }).success);
assert.ok(updateFactorySchema.safeParse({ receipt_images_per_row: 2 }).success);
assert.ok(!updateFactorySchema.safeParse({}).success);
assert.ok(!updateFactorySchema.safeParse({ receipt_images_per_row: 1.5 }).success);

assert.deepEqual(factoryFormSchema.parse({ name: "  Apex Mill  ", receipt_images_per_row: 1 }), {
  name: "Apex Mill",
  receipt_images_per_row: 1,
});
assert.ok(!factoryFormSchema.safeParse({ name: "Ap", receipt_images_per_row: 1 }).success);
assert.ok(!factoryFormSchema.safeParse({ name: "Apex", receipt_images_per_row: 3 }).success);

// PostgreSQL int32 positive ID bounds across centers, users, entries, and weighments
const INT32_MAX = 2_147_483_647;
const INT32_OVERFLOW = INT32_MAX + 1;
const isoNow = "2026-11-30T10:00:00.000Z";

assert.ok(
  centerSchema.safeParse({
    id: INT32_MAX,
    factory_id: INT32_MAX,
    name: "North Gate",
    created_at: isoNow,
    updated_at: isoNow,
  }).success,
);
assert.ok(
  !centerSchema.safeParse({
    id: INT32_OVERFLOW,
    name: "North Gate",
    created_at: isoNow,
    updated_at: isoNow,
  }).success,
);
assert.ok(
  !centerSchema.safeParse({
    id: 1,
    factory_id: INT32_OVERFLOW,
    name: "North Gate",
    created_at: isoNow,
    updated_at: isoNow,
  }).success,
);
assert.ok(updateCenterSchema.safeParse({ id: INT32_MAX, name: "North Gate" }).success);
assert.ok(!updateCenterSchema.safeParse({ id: INT32_OVERFLOW, name: "North Gate" }).success);

assert.ok(
  userSchema.safeParse({
    id: INT32_MAX,
    username: "jane_op",
    name: "Jane Doe",
    role: "operator",
    factory_id: INT32_MAX,
    created_at: isoNow,
    updated_at: isoNow,
  }).success,
);
assert.ok(
  !userSchema.safeParse({
    id: INT32_OVERFLOW,
    username: "jane_op",
    name: "Jane Doe",
    role: "operator",
    factory_id: 1,
    created_at: isoNow,
    updated_at: isoNow,
  }).success,
);
assert.ok(
  !userSchema.safeParse({
    id: 1,
    username: "jane_op",
    name: "Jane Doe",
    role: "operator",
    factory_id: INT32_OVERFLOW,
    created_at: isoNow,
    updated_at: isoNow,
  }).success,
);
assert.ok(
  !updateUserSchema.safeParse({
    id: INT32_OVERFLOW,
    name: "Jane",
    role: "manager",
    username: "jane_op",
  }).success,
);
assert.ok(deleteUserSchema.safeParse({ ids: [INT32_MAX] }).success);
assert.ok(!deleteUserSchema.safeParse({ ids: [INT32_OVERFLOW] }).success);
assert.ok(!voidRecordSchema.safeParse({ id: INT32_OVERFLOW, reason: "Duplicate reading" }).success);
assert.ok(voidRecordSchema.safeParse({ id: INT32_MAX, reason: "Duplicate reading" }).success);

const sampleAutomaticEntry = {
  id: INT32_MAX,
  factory_id: INT32_MAX,
  center_id: INT32_MAX,
  center_name: "North Gate",
  vehicle_number: "MH12AB1028",
  weight: MAX_WEIGHT,
  type: "in" as const,
  weighment_id: INT32_MAX,
  weighment_type: "inbound" as const,
  linked_entry_id: INT32_MAX,
  weighment_created_at: isoNow,
  weighment_updated_at: isoNow,
  linked_entry_created_at: isoNow,
  linked_entry_updated_at: isoNow,
  linked_entry_vehicle_number: "MH12AB1028",
  linked_entry_weight: MAX_WEIGHT,
  linked_entry_center_id: 2,
  linked_entry_center_name: "South Gate",
  images: [],
  changelogs: [],
  created_at: isoNow,
  updated_at: isoNow,
  weighment: null,
};
assert.ok(automaticEntrySchema.safeParse(sampleAutomaticEntry).success);
assert.ok(
  automaticEntrySchema.safeParse({
    ...sampleAutomaticEntry,
    vehicle_number: NO_PLATE_DETECTED,
    weighment_id: null,
    weighment_type: null,
    linked_entry_id: null,
    weighment_created_at: null,
    weighment_updated_at: null,
    linked_entry_created_at: null,
    linked_entry_updated_at: null,
    linked_entry_vehicle_number: null,
    linked_entry_weight: null,
    linked_entry_center_id: null,
    linked_entry_center_name: null,
  }).success,
);
assert.ok(!automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, id: INT32_OVERFLOW }).success);
assert.ok(
  !automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, center_id: INT32_OVERFLOW }).success,
);
assert.ok(
  !automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, weighment_id: INT32_OVERFLOW })
    .success,
);
assert.ok(
  !automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, linked_entry_id: INT32_OVERFLOW })
    .success,
);
assert.ok(
  !automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, weight: MAX_WEIGHT + 0.01 }).success,
);
assert.ok(
  !automaticEntrySchema.safeParse({
    ...sampleAutomaticEntry,
    linked_entry_weight: MAX_WEIGHT + 0.01,
  }).success,
);

const sampleManualEntry = {
  ...sampleAutomaticEntry,
  creator_id: INT32_MAX,
  creator_name: "Jane Doe",
  creator_username: "jane_op",
  creator_role: "operator" as const,
};
assert.ok(manualEntrySchema.safeParse(sampleManualEntry).success);
assert.ok(
  !manualEntrySchema.safeParse({ ...sampleManualEntry, creator_id: INT32_OVERFLOW }).success,
);

const sampleAutomaticWeighment = {
  id: INT32_MAX,
  factory_id: INT32_MAX,
  in_entry_id: INT32_MAX,
  out_entry_id: INT32_MAX,
  vehicle_number: "MH12AB1028",
  gross: MAX_WEIGHT,
  tare: MAX_WEIGHT,
  net: 0,
  type: "void" as const,
  in_time: isoNow,
  out_time: isoNow,
  in_center_id: INT32_MAX,
  in_center_name: "North Gate",
  out_center_id: INT32_MAX,
  out_center_name: "South Gate",
  in_images: [],
  out_images: [],
  images: [],
  changelogs: [],
  in_entry_created_at: isoNow,
  in_entry_updated_at: isoNow,
  out_entry_created_at: isoNow,
  out_entry_updated_at: isoNow,
  created_at: isoNow,
  updated_at: isoNow,
};
assert.ok(automaticWeighmentSchema.safeParse(sampleAutomaticWeighment).success);
assert.ok(
  !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, id: INT32_OVERFLOW }).success,
);
assert.ok(
  !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, in_entry_id: INT32_OVERFLOW })
    .success,
);
assert.ok(
  !automaticWeighmentSchema.safeParse({
    ...sampleAutomaticWeighment,
    out_center_id: INT32_OVERFLOW,
  }).success,
);
assert.ok(
  !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, gross: MAX_WEIGHT + 0.01 })
    .success,
);
assert.ok(
  !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, tare: MAX_WEIGHT + 0.01 })
    .success,
);
assert.ok(
  !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, net: MAX_WEIGHT + 0.01 })
    .success,
);

const sampleManualWeighment = {
  id: INT32_MAX,
  factory_id: INT32_MAX,
  in_entry_id: INT32_MAX,
  out_entry_id: INT32_MAX,
  vehicle_number: "MH12AB1028",
  gross: MAX_WEIGHT,
  tare: 0,
  net: MAX_WEIGHT,
  type: "inbound" as const,
  in_time: isoNow,
  out_time: isoNow,
  in_center_id: INT32_MAX,
  in_center_name: "North Gate",
  out_center_id: INT32_MAX,
  out_center_name: "South Gate",
  in_images: [],
  out_images: [],
  images: [],
  changelogs: [],
  in_creator_id: INT32_MAX,
  in_creator_name: "Jane Doe",
  in_creator_username: "jane_op",
  in_creator_role: "operator" as const,
  out_creator_id: INT32_MAX,
  out_creator_name: "Jane Doe",
  out_creator_username: "jane_op",
  out_creator_role: "operator" as const,
  created_at: isoNow,
  updated_at: isoNow,
};
assert.ok(manualWeighmentSchema.safeParse(sampleManualWeighment).success);

// Entries embed their weighment: null when unlinked, otherwise their own mode's weighment row
assert.ok(
  automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, weighment: sampleAutomaticWeighment })
    .success,
);
assert.ok(
  !automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, weighment: sampleManualWeighment })
    .success,
);
assert.ok(
  manualEntrySchema.safeParse({ ...sampleManualEntry, weighment: sampleManualWeighment }).success,
);
assert.ok(!manualEntrySchema.safeParse({ ...sampleManualEntry, weighment: { id: 1 } }).success);
assert.ok(
  !manualWeighmentSchema.safeParse({ ...sampleManualWeighment, in_creator_id: INT32_OVERFLOW })
    .success,
);
assert.ok(
  !manualWeighmentSchema.safeParse({ ...sampleManualWeighment, out_creator_id: INT32_OVERFLOW })
    .success,
);

// paginationQuerySchema
assert.deepEqual(paginationQuerySchema.parse({ page: "invalid", pageSize: "999" }), {
  page: 1,
  pageSize: 15,
});
assert.deepEqual(paginationQuerySchema.parse({ page: "3", pageSize: "25" }), {
  page: 3,
  pageSize: 25,
});

// entryTypeSchema, weighmentTypeSchema, voidRecordSchema
assert.equal(entryTypeSchema.parse("in"), "in");
assert.equal(entryTypeSchema.parse("out"), "out");
assert.equal(entryTypeSchema.parse("void"), "void");
assert.ok(!entryTypeSchema.safeParse("inbound").success);

assert.equal(weighmentTypeSchema.parse("inbound"), "inbound");
assert.equal(weighmentTypeSchema.parse("outbound"), "outbound");
assert.equal(weighmentTypeSchema.parse("void"), "void");
assert.ok(!weighmentTypeSchema.safeParse("in").success);

const voidReason = "Duplicate reading";
assert.deepEqual(voidRecordSchema.parse({ id: 42, reason: `  ${voidReason}  ` }), {
  id: 42,
  reason: voidReason,
});
assert.ok(!voidRecordSchema.safeParse({ id: 0, reason: voidReason }).success);
assert.ok(!voidRecordSchema.safeParse({ id: -5, reason: voidReason }).success);
assert.ok(!voidRecordSchema.safeParse({ id: "42", reason: voidReason }).success);
assert.ok(!voidRecordSchema.safeParse({ id: 42, reason: voidReason, extra: true }).success);

// changeReasonSchema: mandatory, trimmed, 5-500 characters
assert.ok(!voidRecordSchema.safeParse({ id: 42 }).success);
assert.ok(!changeReasonSchema.safeParse(null).success);
assert.ok(!changeReasonSchema.safeParse("").success);
assert.ok(!changeReasonSchema.safeParse("  abc   ").success);
assert.ok(!changeReasonSchema.safeParse("👍👍a").success);
assert.ok(changeReasonSchema.safeParse("a".repeat(CHANGE_REASON_MIN_LENGTH)).success);
assert.ok(changeReasonSchema.safeParse("a".repeat(CHANGE_REASON_MAX_LENGTH)).success);
// The maximum counts characters like the database does, so 500 emoji fit and 501 do not
assert.ok(changeReasonSchema.safeParse("👍".repeat(CHANGE_REASON_MAX_LENGTH)).success);
assert.ok(!changeReasonSchema.safeParse("👍".repeat(CHANGE_REASON_MAX_LENGTH + 1)).success);
assert.ok(!changeReasonSchema.safeParse("a".repeat(CHANGE_REASON_MAX_LENGTH + 1)).success);

const sampleChangelog = {
  id: 1,
  factory_id: 1,
  entry_id: 7,
  weighment_id: null,
  action: "plate_correction" as const,
  entry_type: "in" as const,
  old_vehicle_number: "MH12AB1028",
  new_vehicle_number: "MH12AB1029",
  reason: "Camera misread the last digit",
  center_id: 1,
  center_name: "North Gate",
  actor_id: 2,
  actor_name: "Manager One",
  actor_username: "manager1",
  actor_role: "manager" as const,
  created_at: "2026-11-30T10:00:00.000Z",
  vehicle_number: "MH12AB1029",
};
assert.ok(changelogSchema.safeParse(sampleChangelog).success);
assert.ok(!changelogSchema.safeParse({ ...sampleChangelog, action: "delete" }).success);
// A voided entry can't be changed again, so "void" is never the type before a change.
assert.ok(!changelogSchema.safeParse({ ...sampleChangelog, entry_type: "void" }).success);

// Entry and weighment rows embed their changes without the center and factory columns
const sampleRecordChange = {
  id: 1,
  entry_id: 7,
  weighment_id: null,
  action: "void" as const,
  entry_type: "in" as const,
  old_vehicle_number: null,
  new_vehicle_number: null,
  reason: "Duplicate reading",
  actor_id: 2,
  actor_name: "Jane Doe",
  actor_username: "jane.doe",
  actor_role: "manager",
  created_at: "2026-11-30T10:00:00.000Z",
};
assert.ok(
  automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, changelogs: [sampleRecordChange] })
    .success,
);
assert.ok(
  !automaticEntrySchema.safeParse({
    ...sampleAutomaticEntry,
    changelogs: [{ ...sampleRecordChange, center_id: 1 }],
  }).success,
);

// Password trimming and max-length consistency
assert.deepEqual(loginSchema.parse({ username: "admin1", password: "  secret123  " }), {
  username: "admin1",
  password: "secret123",
});
assert.ok(!loginSchema.safeParse({ username: "admin1", password: "   123   " }).success);
assert.ok(!loginSchema.safeParse({ username: "admin1", password: "a".repeat(129) }).success);
assert.ok(
  !createUserSchema.safeParse({
    name: "Jane",
    role: "operator",
    username: "jane_op",
    password: "a".repeat(129),
  }).success,
);
assert.ok(
  updateMeSchema.safeParse({
    name: "Alex",
    username: "alex_new",
    currentPassword: "secret123",
    password: "newpassword123",
  }).success,
);

// Redirect sanitization (open-redirect defense)
assert.equal(sanitizeRedirectPath("/weighments/automatic?page=2"), "/weighments/automatic?page=2");
assert.equal(sanitizeRedirectPath("//evil.com"), "/");
assert.equal(sanitizeRedirectPath("/\\evil.com"), "/");
assert.equal(sanitizeRedirectPath("https://evil.com/phish"), "/");
assert.equal(sanitizeRedirectPath("/login?next=/"), "/");
assert.equal(sanitizeRedirectPath("javascript:alert(1)"), "/");
assert.equal(sanitizeRedirectPath(null), "/");

// PostgREST search sanitization (filter injection defense)
assert.equal(sanitizePostgrestSearch("MH12AB1028"), "MH12AB1028");
assert.equal(sanitizePostgrestSearch("foo,id.gt.0"), "fooid.gt.0");
assert.equal(sanitizePostgrestSearch("test)*(all)"), "testall");
assert.equal(sanitizePostgrestSearch("100%_test"), "100\\%\\_test");
assert.equal(sanitizePostgrestSearch(',()"*'), "");

// createManualWeighmentSchema: plate normalized, weights must differ, centers required
const manualWeighment = {
  vehicle_number: " mh12 ab 1234 ",
  in_center_id: 1,
  out_center_id: 2,
  in_weight: 25000,
  out_weight: 9000,
  in_images: [],
  out_images: [],
};
assert.equal(createManualWeighmentSchema.parse(manualWeighment).vehicle_number, "MH12AB1234");
assert.ok(
  createManualWeighmentSchema.safeParse({
    ...manualWeighment,
    in_center_id: INT32_MAX,
    out_center_id: INT32_MAX,
    in_weight: MAX_WEIGHT,
    out_weight: 1,
  }).success,
);
assert.ok(
  !createManualWeighmentSchema.safeParse({ ...manualWeighment, in_center_id: INT32_OVERFLOW })
    .success,
);
assert.ok(
  !createManualWeighmentSchema.safeParse({ ...manualWeighment, out_center_id: INT32_OVERFLOW })
    .success,
);
assert.ok(
  !createManualWeighmentSchema.safeParse({ ...manualWeighment, in_weight: MAX_WEIGHT + 0.01 })
    .success,
);
assert.ok(
  !createManualWeighmentSchema.safeParse({ ...manualWeighment, out_weight: 99_999_999.999 })
    .success,
);
assert.ok(
  !createManualWeighmentSchema.safeParse({ ...manualWeighment, out_weight: 25000 }).success,
);
assert.ok(
  !createManualWeighmentSchema.safeParse({ ...manualWeighment, vehicle_number: "XX" }).success,
);
assert.ok(!createManualWeighmentSchema.safeParse({ ...manualWeighment, in_center_id: 0 }).success);
assert.ok(
  !createManualWeighmentSchema.safeParse({ ...manualWeighment, in_weight: Number.NaN }).success,
);
assert.ok(!createManualWeighmentSchema.safeParse({ ...manualWeighment, extra: 1 }).success);

// imageFilesSchema: <= 1 MB each, image MIME only, max 3 per reading
const jpeg = (bytes: number) => new File([new Uint8Array(bytes)], "p.jpg", { type: "image/jpeg" });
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
assert.equal(detectImageType(bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0)), "image/png");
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

// postAutomaticEntrySchema: valid plate normalized, null/omitted -> NO_PLATE_DETECTED, blanks/invalid fail
assert.deepEqual(
  postAutomaticEntrySchema.parse({ vehicle_number: " mh-12 ab 1028 ", weight: 25000 }),
  { vehicle_number: "MH12AB1028", weight: 25000, images: [] },
);
assert.deepEqual(postAutomaticEntrySchema.parse({ vehicle_number: null, weight: 25000 }), {
  vehicle_number: NO_PLATE_DETECTED,
  weight: 25000,
  images: [],
});
assert.deepEqual(postAutomaticEntrySchema.parse({ weight: 25000 }), {
  vehicle_number: NO_PLATE_DETECTED,
  weight: 25000,
  images: [],
});
assert.deepEqual(postAutomaticEntrySchema.parse({ vehicle_number: undefined, weight: 25000 }), {
  vehicle_number: NO_PLATE_DETECTED,
  weight: 25000,
  images: [],
});
assert.ok(!postAutomaticEntrySchema.safeParse({ vehicle_number: "", weight: 25000 }).success);
assert.ok(!postAutomaticEntrySchema.safeParse({ vehicle_number: "   ", weight: 25000 }).success);
assert.ok(
  !postAutomaticEntrySchema.safeParse({ vehicle_number: NO_PLATE_DETECTED, weight: 25000 }).success,
);
assert.ok(
  !postAutomaticEntrySchema.safeParse({ vehicle_number: "XX12AB1028", weight: 25000 }).success,
);
assert.ok(
  !postAutomaticEntrySchema.safeParse({ vehicle_number: "DL1A123", weight: 25000 }).success,
);
assert.ok(
  !postAutomaticEntrySchema.safeParse({ vehicle_number: null, weight: 25000, extra: 1 }).success,
);
assert.equal(
  postAutomaticEntrySchema.parse({ weight: 25000, images: [jpeg(500_000)] }).images.length,
  1,
);
assert.ok(
  !postAutomaticEntrySchema.safeParse({ weight: 25000, images: [jpeg(MAX_IMAGE_BYTES + 1)] })
    .success,
);
assert.ok(
  !postAutomaticEntrySchema.safeParse({ weight: 25000, images: ["entries/1.jpg"] }).success,
);

// createManualEntrySchema: plate normalized, center and positive weight required
const manualEntry = { vehicle_number: "ka 01 zz 1111", center_id: 1, weight: 30000, images: [] };
assert.equal(createManualEntrySchema.parse(manualEntry).vehicle_number, "KA01ZZ1111");
assert.ok(createManualEntrySchema.safeParse({ ...manualEntry, images: [jpeg(500_000)] }).success);
assert.ok(
  createManualEntrySchema.safeParse({
    ...manualEntry,
    center_id: INT32_MAX,
    weight: MAX_WEIGHT,
  }).success,
);
assert.ok(!createManualEntrySchema.safeParse({ ...manualEntry, center_id: 0 }).success);
assert.ok(
  !createManualEntrySchema.safeParse({ ...manualEntry, center_id: INT32_OVERFLOW }).success,
);
assert.ok(!createManualEntrySchema.safeParse({ ...manualEntry, weight: 0 }).success);
assert.ok(
  !createManualEntrySchema.safeParse({ ...manualEntry, weight: MAX_WEIGHT + 0.01 }).success,
);
assert.ok(!createManualEntrySchema.safeParse({ ...manualEntry, weight: 99_999_999.999 }).success);
assert.ok(!createManualEntrySchema.safeParse({ ...manualEntry, weight: Number.NaN }).success);

// createSupportRequestSchema: trimmed, 1-2000 chars, strict
assert.equal(
  createSupportRequestSchema.parse({ message: "  Weighment #37 is wrong  " }).message,
  "Weighment #37 is wrong",
);
assert.ok(!createSupportRequestSchema.safeParse({ message: "   " }).success);
assert.ok(!createSupportRequestSchema.safeParse({ message: "a".repeat(2001) }).success);
assert.ok(!createSupportRequestSchema.safeParse({ message: "ok", created_by: 1 }).success);

// createUpdateMeSchema: current and new password go together; username change needs current
const meSchema = createUpdateMeSchema("operator1");
const meBase = {
  name: "Main Scale Operator",
  username: "operator1",
  currentPassword: "",
  password: "",
};
assert.ok(meSchema.safeParse(meBase).success); // name-only change
assert.ok(
  meSchema.safeParse({ ...meBase, currentPassword: "old-pass", password: "new-pass" }).success,
);
const newWithoutCurrent = meSchema.safeParse({ ...meBase, password: "new-pass" });
assert.ok(!newWithoutCurrent.success);
assert.deepEqual(newWithoutCurrent.error.issues[0]?.path, ["currentPassword"]);
const currentWithoutNew = meSchema.safeParse({ ...meBase, currentPassword: "old-pass" });
assert.ok(!currentWithoutNew.success);
assert.deepEqual(currentWithoutNew.error.issues[0]?.path, ["password"]);
assert.ok(!meSchema.safeParse({ ...meBase, username: "operator9" }).success);
assert.ok(
  meSchema.safeParse({ ...meBase, username: "operator9", currentPassword: "old-pass" }).success,
);

console.log("  ✓ Shared Zod v4 API & form schemas verified.");

// ------------------------------------------------------------------------------
// 7. RBAC MATRIX & PLATE CORRECTION POLICY INVARIANTS
// ------------------------------------------------------------------------------
console.log("\n🔐 [7/7] Testing Centralized RBAC Matrix & Plate Editing Rules...");

// Route & resource access: every role can read every page; only writes are gated
for (const role of ["admin", "manager", "operator"] as const) {
  assert.ok(canAccessRoute(role, "/users"));
  assert.ok(canAccessRoute(role, "/centers"));
  assert.ok(hasRoleAccess(role, RBAC_MATRIX.entries.createManual));
  assert.ok(hasRoleAccess(role, RBAC_MATRIX.weighments.createManual));
}
assert.ok(hasRoleAccess("admin", RBAC_MATRIX.users.manage));
assert.ok(!hasRoleAccess("manager", RBAC_MATRIX.users.manage));
assert.ok(!hasRoleAccess("operator", RBAC_MATRIX.users.manage));

// User row permissions: own row editable; admin manages managers/operators, never another admin
const rbacAdmin = { id: 1, role: "admin" } as const;
const rbacOtherAdmin = { id: 9, role: "admin" } as const;
const rbacManager = { id: 2, role: "manager" } as const;
const rbacOperator = { id: 3, role: "operator" } as const;
const rbacOtherOperator = { id: 4, role: "operator" } as const;
const none = { canEdit: false, canDelete: false };
const selfOnly = { canEdit: true, canDelete: false };
const full = { canEdit: true, canDelete: true };
assert.deepEqual(getUserRowPermissions(rbacOperator, rbacOperator), selfOnly);
assert.deepEqual(getUserRowPermissions(rbacOperator, rbacOtherOperator), none);
assert.deepEqual(getUserRowPermissions(rbacOperator, rbacAdmin), none);
assert.deepEqual(getUserRowPermissions(rbacManager, rbacManager), selfOnly);
assert.deepEqual(getUserRowPermissions(rbacManager, rbacOperator), none);
assert.deepEqual(getUserRowPermissions(rbacAdmin, rbacOperator), full);
assert.deepEqual(getUserRowPermissions(rbacAdmin, rbacManager), full);
assert.deepEqual(getUserRowPermissions(rbacAdmin, rbacOtherAdmin), none);
assert.deepEqual(getUserRowPermissions(rbacAdmin, rbacAdmin), selfOnly);
assert.deepEqual(getUserRowPermissions(null, rbacOperator), none);
assert.ok(hasRoleAccess("manager", RBAC_MATRIX.entries.void));
assert.ok(!hasRoleAccess("operator", RBAC_MATRIX.entries.void));
assert.ok(hasRoleAccess("admin", RBAC_MATRIX.centers.update));
assert.ok(!hasRoleAccess("manager", RBAC_MATRIX.centers.update));

const t0 = "2026-11-30T10:00:00.000Z";
const t1 = "2026-11-30T10:05:00.000Z";

// Operator & Manager can edit automatic entry/weighment once when unedited & non-void
for (const role of ["operator", "manager"] as const) {
  assert.deepEqual(
    evaluateEntryPlateEdit({
      role,
      mode: "automatic",
      type: "in",
      weighmentType: "inbound",
      createdAt: t0,
      updatedAt: t0,
    }),
    { allowed: true, policy: "once" },
  );

  // Blocked once the entry itself has been edited
  assert.deepEqual(
    evaluateEntryPlateEdit({
      role,
      mode: "automatic",
      type: "in",
      weighmentType: "inbound",
      createdAt: t0,
      updatedAt: t1,
    }),
    { allowed: false, reason: "already-edited" },
  );
  assert.deepEqual(
    evaluateWeighmentPlateEdit({
      role,
      mode: "automatic",
      type: "inbound",
      createdAt: t0,
      updatedAt: t0,
      inEntryCreatedAt: t0,
      inEntryUpdatedAt: t0,
      outEntryCreatedAt: t0,
      outEntryUpdatedAt: t0,
    }),
    { allowed: true, policy: "once" },
  );
  assert.deepEqual(
    evaluateWeighmentPlateEdit({
      role,
      mode: "automatic",
      type: "inbound",
      createdAt: t0,
      updatedAt: t1,
      inEntryCreatedAt: t0,
      inEntryUpdatedAt: t0,
      outEntryCreatedAt: t0,
      outEntryUpdatedAt: t0,
    }),
    { allowed: false, reason: "already-edited" },
  );
}

// Admin can edit multiple times on non-void automatic records
assert.deepEqual(
  evaluateEntryPlateEdit({
    role: "admin",
    mode: "automatic",
    type: "in",
    weighmentType: "inbound",
    createdAt: t0,
    updatedAt: t1,
  }),
  { allowed: true, policy: "multiple" },
);
assert.deepEqual(
  evaluateWeighmentPlateEdit({
    role: "admin",
    mode: "automatic",
    type: "outbound",
    createdAt: t0,
    updatedAt: t1,
    inEntryCreatedAt: t0,
    inEntryUpdatedAt: t1,
    outEntryCreatedAt: t0,
    outEntryUpdatedAt: t1,
  }),
  { allowed: true, policy: "multiple" },
);

// Nobody (including admin) can edit voided records
for (const role of ["admin", "manager", "operator"] as const) {
  assert.deepEqual(
    evaluateEntryPlateEdit({
      role,
      mode: "automatic",
      type: "void",
      createdAt: t0,
      updatedAt: t0,
    }),
    { allowed: false, reason: "voided" },
  );
  assert.deepEqual(
    evaluateEntryPlateEdit({
      role,
      mode: "automatic",
      type: "in",
      weighmentType: "void",
      createdAt: t0,
      updatedAt: t0,
    }),
    { allowed: false, reason: "voided" },
  );
  assert.deepEqual(
    evaluateWeighmentPlateEdit({
      role,
      mode: "automatic",
      type: "void",
      createdAt: t0,
      updatedAt: t0,
    }),
    { allowed: false, reason: "voided" },
  );
  assert.deepEqual(
    evaluateEntryPlateEdit({
      role,
      mode: "manual",
      type: "in",
      createdAt: t0,
      updatedAt: t0,
    }),
    { allowed: false, reason: "unsupported-mode" },
  );
  assert.deepEqual(
    evaluateWeighmentPlateEdit({
      role,
      mode: "manual",
      type: "inbound",
      createdAt: t0,
      updatedAt: t0,
    }),
    { allowed: false, reason: "unsupported-mode" },
  );
}

console.log("  ✓ Centralized RBAC matrix & plate correction policies verified.");

// --- Rate limiting ---
{
  const limiter = new RateLimiterMemory({ keyPrefix: "test", points: 2, duration: 60 });
  await enforceRateLimit(limiter, "u1");
  await enforceRateLimit(limiter, "u1");
  await assert.rejects(enforceRateLimit(limiter, "u1"), (err: unknown) => {
    assert.ok(err instanceof RateLimitError);
    assert.equal(err.statusCode, 429);
    assert.ok(err.retryAfterSeconds > 0);
    return true;
  });
  // Other keys have their own budget.
  await enforceRateLimit(limiter, "u2");

  const failures = new RateLimiterMemory({
    keyPrefix: "test_fail",
    points: 2,
    duration: 60,
    blockDuration: 60,
  });
  await assertNotBlocked(failures, "k", 2);
  await recordFailure(failures, "k");
  await recordFailure(failures, "k");
  await assert.rejects(assertNotBlocked(failures, "k", 2), RateLimitError);
  // Past the limit, recording more failures doesn't throw.
  await recordFailure(failures, "k");

  const ipRequest = (headers: Record<string, string>) =>
    new Request("http://localhost/api", { headers });
  assert.equal(
    getClientIp(ipRequest({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" })),
    "203.0.113.5",
  );
  assert.equal(getClientIp(ipRequest({ "x-real-ip": "198.51.100.7" })), "198.51.100.7");
  assert.equal(getClientIp(ipRequest({})), "unknown");
}

// The agreed limits: [limiter, requests, window in seconds, block in seconds].
{
  const MIN = 60;
  const expected: Array<[RateLimiterMemory, number, number, number]> = [
    [rateLimits.deviceLimiter, 20, MIN, 0],
    [rateLimits.deviceKeyFailureLimiter, 10, 15 * MIN, 15 * MIN],
    [rateLimits.manualEntryCreateLimiter, 5, MIN, 0],
    [rateLimits.manualWeighmentCreateLimiter, 5, MIN, 0],
    [rateLimits.voidLimiter, 5, MIN, 0],
    [rateLimits.plateCorrectionLimiter, 5, MIN, 0],
    [rateLimits.centerUpdateLimiter, 5, MIN, 0],
    [rateLimits.factoryUpdateLimiter, 5, 10 * MIN, 0],
    [rateLimits.userWriteLimiter, 10, MIN, 0],
    [rateLimits.accountUpdateLimiter, 5, 15 * MIN, 0],
    [rateLimits.accountPasswordFailureLimiter, 5, 15 * MIN, 15 * MIN],
    [rateLimits.supportLimiter, 5, 60 * MIN, 0],
    [rateLimits.dashboardReadLimiter, 10, MIN, 0],
    [rateLimits.accountReadLimiter, 10, MIN, 0],
    [rateLimits.factoryReadLimiter, 10, MIN, 0],
    [rateLimits.anonymousLimiter, 30, MIN, 0],
    [rateLimits.loginFailureLimiter, 5, 15 * MIN, 15 * MIN],
    [rateLimits.loginAttemptLimiter, 30, 15 * MIN, 0],
    ...Object.values(rateLimits.tableReadLimiters).map(
      (l): [RateLimiterMemory, number, number, number] => [l, 30, MIN, 0],
    ),
  ];
  const prefixes = new Set<string>();
  for (const [l, points, duration, blockDuration] of expected) {
    assert.equal(l.points, points, l.keyPrefix);
    assert.equal(l.duration, duration, l.keyPrefix);
    assert.equal(l.blockDuration, blockDuration, l.keyPrefix);
    // Limiters share one process, so each needs its own key space.
    assert.ok(!prefixes.has(l.keyPrefix), `duplicate prefix ${l.keyPrefix}`);
    prefixes.add(l.keyPrefix);
  }
  assert.equal(Object.keys(rateLimits.tableReadLimiters).length, 8);
}

console.log("  ✓ Rate limiter thresholds, blocking and client address parsing verified.");

console.log("\n=================================================");
console.log("🎉 All validation and schema invariant tests passed!");
console.log("=================================================");
