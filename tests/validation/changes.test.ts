import assert from "node:assert/strict";
import { test } from "vitest";
import { changelogSchema, recordChangeSchema } from "@/schemas/changelog";
import { automaticEntrySchema, entryTypeSchema } from "@/schemas/entries";
import {
  CHANGE_REASON_MAX_LENGTH,
  CHANGE_REASON_MIN_LENGTH,
  changeReasonSchema,
  voidRecordSchema,
} from "@/schemas/records";
import { weighmentTypeSchema } from "@/schemas/weighments";
import { OTHER_USER_ID, sampleAutomaticEntry, sampleManualEntry, USER_ID } from "./fixtures.ts";

test("Entry types, weighment types and voids", () => {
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
});

test("changeReasonSchema, changelog rows and embedded changes", () => {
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
    actor_id: USER_ID,
    actor_name: "Manager One",
    actor_username: "manager1",
    actor_role: "manager" as const,
    created_at: "2026-11-30T10:00:00.000Z",
    vehicle_number: "MH12AB1029",
    entry: sampleAutomaticEntry,
  };
  assert.ok(changelogSchema.safeParse(sampleChangelog).success);
  assert.ok(changelogSchema.safeParse({ ...sampleChangelog, entry: sampleManualEntry }).success);
  assert.ok(!changelogSchema.safeParse({ ...sampleChangelog, entry: null }).success);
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
    actor_id: OTHER_USER_ID,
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

  // Actors are users, so their ids are text: an integer id no longer parses
  assert.ok(recordChangeSchema.safeParse(sampleRecordChange).success);
  assert.ok(!recordChangeSchema.safeParse({ ...sampleRecordChange, actor_id: 2 }).success);
  assert.ok(!recordChangeSchema.safeParse({ ...sampleRecordChange, actor_id: "" }).success);
  assert.ok(!recordChangeSchema.safeParse({ ...sampleRecordChange, actor_role: "base" }).success);
});
