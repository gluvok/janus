import { expect, test } from "vitest";
import {
  CHANGE_REASON_MAX_LENGTH,
  CHANGE_REASON_MIN_LENGTH,
  changeReasonSchema,
} from "../../lib/validation/helpers.ts";
import { automaticEntrySchema, entryTypeSchema } from "../../lib/schemas/entries/index.ts";
import { voidRecordSchema } from "../../lib/validation/void.ts";
import { changeSchema } from "../../lib/schemas/changes/index.ts";
import { weighmentTypeSchema } from "../../lib/schemas/weighments/index.ts";
import {
  sampleAutomaticEntry,
  sampleAutomaticWeighment,
  sampleManualEntry,
  sampleManualWeighment,
} from "./fixtures.ts";

test("Entry types, weighment types and voids", () => {
  expect(entryTypeSchema.parse("in")).toBe("in");
  expect(entryTypeSchema.parse("out")).toBe("out");
  expect(entryTypeSchema.parse("void")).toBe("void");
  expect(entryTypeSchema.safeParse("inbound").success).toBe(false);

  expect(weighmentTypeSchema.parse("inbound")).toBe("inbound");
  expect(weighmentTypeSchema.parse("outbound")).toBe("outbound");
  expect(weighmentTypeSchema.parse("void")).toBe("void");
  expect(weighmentTypeSchema.parse("split")).toBe("split");
  expect(weighmentTypeSchema.safeParse("in").success).toBe(false);

  const voidReason = "Duplicate reading";
  expect(voidRecordSchema.parse({ id: 42, reason: `  ${voidReason}  ` })).toEqual({
    id: 42,
    reason: voidReason,
  });
  expect(voidRecordSchema.safeParse({ id: 0, reason: voidReason }).success).toBe(false);
  expect(voidRecordSchema.safeParse({ id: -5, reason: voidReason }).success).toBe(false);
  expect(voidRecordSchema.safeParse({ id: "42", reason: voidReason }).success).toBe(false);
  expect(voidRecordSchema.safeParse({ id: 42, reason: voidReason, extra: true }).success).toBe(
    false,
  );
  expect(voidRecordSchema.safeParse({ id: 42 }).success).toBe(false);
});

test("changeReasonSchema takes 5-500 characters after trimming", () => {
  expect(changeReasonSchema.safeParse(null).success).toBe(false);
  expect(changeReasonSchema.safeParse("").success).toBe(false);
  expect(changeReasonSchema.safeParse("  abc   ").success).toBe(false);
  expect(changeReasonSchema.safeParse("👍👍a").success).toBe(false);
  expect(changeReasonSchema.safeParse("a".repeat(CHANGE_REASON_MIN_LENGTH)).success).toBe(true);
  expect(changeReasonSchema.safeParse("a".repeat(CHANGE_REASON_MAX_LENGTH)).success).toBe(true);
  // The maximum counts characters like the database does, so 500 emoji fit and 501 do not
  expect(changeReasonSchema.safeParse("👍".repeat(CHANGE_REASON_MAX_LENGTH)).success).toBe(true);
  expect(changeReasonSchema.safeParse("👍".repeat(CHANGE_REASON_MAX_LENGTH + 1)).success).toBe(
    false,
  );
  expect(changeReasonSchema.safeParse("a".repeat(CHANGE_REASON_MAX_LENGTH + 1)).success).toBe(
    false,
  );
});

test("change rows embed their entry and the weighments before and after", () => {
  const sampleChange = {
    id: 1,
    factory_id: 1,
    entry_id: 7,
    weighment_id: null,
    new_weighment_id: null,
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
    entry: sampleAutomaticEntry,
    weighment: null,
    new_weighment: null,
  };
  expect(changeSchema.safeParse(sampleChange).success).toBe(true);
  // The weighments before and after the change are embedded as their view rows, or null
  expect(
    changeSchema.safeParse({
      ...sampleChange,
      weighment_id: 1,
      new_weighment_id: 2,
      weighment: { ...sampleAutomaticWeighment, type: "split" },
      new_weighment: sampleManualWeighment,
    }).success,
  ).toBe(true);
  expect(changeSchema.safeParse({ ...sampleChange, new_weighment_id: undefined }).success).toBe(
    false,
  );
  expect(changeSchema.safeParse({ ...sampleChange, new_weighment: undefined }).success).toBe(false);
  // A split row: the partner of a corrected entry, with no plates and the weighment it left
  expect(
    changeSchema.safeParse({
      ...sampleChange,
      action: "split",
      entry_type: "out",
      old_vehicle_number: null,
      new_vehicle_number: null,
      weighment_id: 1,
      new_weighment_id: null,
      weighment: { ...sampleAutomaticWeighment, type: "split" },
    }).success,
  ).toBe(true);
  expect(changeSchema.safeParse({ ...sampleChange, entry: sampleManualEntry }).success).toBe(true);
  expect(changeSchema.safeParse({ ...sampleChange, entry: null }).success).toBe(false);
  expect(changeSchema.safeParse({ ...sampleChange, action: "delete" }).success).toBe(false);
  // A voided entry can't be changed again, so "void" is never the type before a change.
  expect(changeSchema.safeParse({ ...sampleChange, entry_type: "void" }).success).toBe(false);
});

test("entry and weighment rows embed their changes without the center and factory columns", () => {
  const sampleRecordChange = {
    id: 1,
    entry_id: 7,
    weighment_id: null,
    new_weighment_id: null,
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
  expect(
    automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, changes: [sampleRecordChange] })
      .success,
  ).toBe(true);
  expect(
    automaticEntrySchema.safeParse({
      ...sampleAutomaticEntry,
      changes: [{ ...sampleRecordChange, center_id: 1 }],
    }).success,
  ).toBe(false);
  expect(
    automaticEntrySchema.safeParse({
      ...sampleAutomaticEntry,
      changes: [{ ...sampleRecordChange, action: "split", weighment_id: 3 }],
    }).success,
  ).toBe(true);
  const { new_weighment_id: _, ...withoutNewWeighment } = sampleRecordChange;
  expect(
    automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, changes: [withoutNewWeighment] })
      .success,
  ).toBe(false);
});
