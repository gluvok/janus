import assert from "node:assert/strict";
import fc from "fast-check";
import { test } from "vitest";
import { recordChangeSchema } from "@/schemas/changes";
import {
  automaticEntrySchema,
  manualEntrySchema,
  NO_PLATE_DETECTED,
  AUTOMATIC_ENTRY_SELECT_PROJECTION,
} from "@/schemas/entries";
import { voidRecordSchema } from "@/schemas/records";
import {
  automaticWeighmentSchema,
  manualWeighmentSchema,
  MAX_WEIGHT_KG,
} from "@/schemas/weighments";
import {
  INT32_MAX,
  INT32_OVERFLOW,
  isoNow,
  sampleAutomaticEntry,
  sampleAutomaticWeighment,
  sampleManualEntry,
  sampleManualWeighment,
} from "./fixtures.ts";

test("Entry and weighment rows within PostgreSQL int32 bounds", () => {
  // int32 positive ID bounds across entries and weighments; user ids are text, not integers
  assert.ok(
    !voidRecordSchema.safeParse({ id: INT32_OVERFLOW, reason: "Duplicate reading" }).success,
  );
  assert.ok(voidRecordSchema.safeParse({ id: INT32_MAX, reason: "Duplicate reading" }).success);

  assert.ok(automaticEntrySchema.safeParse(sampleAutomaticEntry).success);
  assert.ok(
    automaticEntrySchema.safeParse({
      ...sampleAutomaticEntry,
      vehicle_number: NO_PLATE_DETECTED,
      weighment_id: null,
      weighment_type: null,
      linked_entry_id: null,
      linked_entry_vehicle_number: null,
      linked_entry_weight: null,
      linked_entry_center_id: null,
      linked_entry_center_name: null,
      is_linked: false,
    }).success,
  );
  assert.ok(
    !automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, id: INT32_OVERFLOW }).success,
  );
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
    !automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, weight: MAX_WEIGHT_KG + 1 }).success,
  );
  assert.ok(
    !automaticEntrySchema.safeParse({
      ...sampleAutomaticEntry,
      linked_entry_weight: MAX_WEIGHT_KG + 1,
    }).success,
  );

  assert.ok(manualEntrySchema.safeParse(sampleManualEntry).success);
  // creator_id is the text id of a Better Auth user
  assert.ok(!manualEntrySchema.safeParse({ ...sampleManualEntry, creator_id: 1 }).success);
  assert.ok(!manualEntrySchema.safeParse({ ...sampleManualEntry, creator_id: "" }).success);
  assert.ok(!manualEntrySchema.safeParse({ ...sampleManualEntry, creator_role: "base" }).success);

  assert.ok(automaticWeighmentSchema.safeParse(sampleAutomaticWeighment).success);
  assert.ok(
    !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, id: INT32_OVERFLOW })
      .success,
  );
  assert.ok(
    !automaticWeighmentSchema.safeParse({
      ...sampleAutomaticWeighment,
      in_entry_id: INT32_OVERFLOW,
    }).success,
  );
  assert.ok(
    !automaticWeighmentSchema.safeParse({
      ...sampleAutomaticWeighment,
      out_center_id: INT32_OVERFLOW,
    }).success,
  );
  assert.ok(
    !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, gross: MAX_WEIGHT_KG + 1 })
      .success,
  );
  assert.ok(
    !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, tare: MAX_WEIGHT_KG + 1 })
      .success,
  );
  assert.ok(
    !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, net: MAX_WEIGHT_KG + 1 })
      .success,
  );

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
    !manualWeighmentSchema.safeParse({ ...sampleManualWeighment, in_creator_id: 1 }).success,
  );
  assert.ok(
    !manualWeighmentSchema.safeParse({ ...sampleManualWeighment, out_creator_id: 1 }).success,
  );
});

test("Rows hold whole kg, R2 keys, plate_edited and is_linked", () => {
  // Weights are whole kilograms, as the integer columns store them
  for (const weight of [0, -1, 0.5, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.ok(!automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, weight }).success);
    assert.ok(!manualEntrySchema.safeParse({ ...sampleManualEntry, weight }).success);
    assert.ok(
      !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, gross: weight }).success,
    );
  }
  assert.ok(
    !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, net: -1 }).success,
    "gross >= tare, so net is never negative",
  );
  assert.ok(!automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, tare: 0 }).success);

  // images are arrays of R2 key strings, never files or empty keys
  assert.ok(!automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, images: [1] }).success);
  assert.ok(!automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, images: [""] }).success);
  assert.ok(!automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, images: "k.jpg" }).success);
  assert.ok(
    !manualWeighmentSchema.safeParse({ ...sampleManualWeighment, in_images: [null] }).success,
  );

  // plate_edited replaces the timestamp comparison, and is required and boolean
  const { plate_edited: _omitted, ...withoutPlateEdited } = sampleAutomaticEntry;
  assert.ok(!automaticEntrySchema.safeParse(withoutPlateEdited).success);
  assert.ok(!automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, plate_edited: 0 }).success);
  assert.ok(
    automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, plate_edited: true }).success,
  );
  assert.ok(
    !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, plate_edited: "yes" })
      .success,
  );
  const { is_linked: _linked, ...withoutIsLinked } = sampleManualEntry;
  assert.ok(!manualEntrySchema.safeParse(withoutIsLinked).success);

  // The timestamp columns the old comparison read are gone: strict rows refuse them
  for (const column of [
    "weighment_created_at",
    "weighment_updated_at",
    "linked_entry_created_at",
    "linked_entry_updated_at",
  ]) {
    assert.ok(
      !automaticEntrySchema.safeParse({ ...sampleAutomaticEntry, [column]: isoNow }).success,
    );
  }
  for (const column of ["in_entry_created_at", "in_entry_updated_at", "out_entry_updated_at"]) {
    assert.ok(
      !automaticWeighmentSchema.safeParse({ ...sampleAutomaticWeighment, [column]: isoNow })
        .success,
    );
    assert.ok(
      !manualWeighmentSchema.safeParse({ ...sampleManualWeighment, [column]: isoNow }).success,
    );
  }

  // The SELECT projection lists exactly the row's columns, derived ones included
  const columns = AUTOMATIC_ENTRY_SELECT_PROJECTION.split(", ");
  assert.deepEqual([...columns].sort(), Object.keys(sampleAutomaticEntry).sort());
  assert.ok(columns.includes("plate_edited") && columns.includes("is_linked"));
});

test("Fixture rows round-trip through their row schemas", () => {
  const cases = [
    [automaticEntrySchema, sampleAutomaticEntry],
    [manualEntrySchema, sampleManualEntry],
    [automaticWeighmentSchema, sampleAutomaticWeighment],
    [manualWeighmentSchema, sampleManualWeighment],
  ] as const;
  for (const [schema, row] of cases) {
    const parsed = schema.parse(row);
    assert.deepEqual(parsed, row);
    assert.deepEqual(schema.parse(parsed), parsed);
  }
});

test("Property: any valid generated row parses and re-parses to the same value", () => {
  const id = fc.integer({ min: 1, max: INT32_MAX });
  const kg = fc.integer({ min: 1, max: MAX_WEIGHT_KG });
  const text = fc.string({ minLength: 1, maxLength: 40 });
  const role = fc.constantFrom("admin", "manager", "operator");
  const keys = fc.array(fc.string({ minLength: 1, maxLength: 60 }), { maxLength: 6 });
  const change = fc.record(
    {
      id,
      entry_id: id,
      weighment_id: fc.option(id, { nil: null }),
      new_weighment_id: fc.option(id, { nil: null }),
      action: fc.constantFrom("void", "plate_correction", "split"),
      entry_type: fc.constantFrom("in", "out"),
      old_vehicle_number: fc.option(text, { nil: null }),
      new_vehicle_number: fc.option(text, { nil: null }),
      reason: text,
      actor_id: fc.uuid(),
      actor_name: text,
      actor_username: text,
      actor_role: role,
      created_at: fc.constant(isoNow),
    },
    { noNullPrototype: true },
  );
  const entryFields = fc.record({
    id,
    factory_id: id,
    center_id: id,
    weight: kg,
    type: fc.constantFrom("in", "out", "void"),
    is_linked: fc.boolean(),
    images: keys,
    changes: fc.array(change, { maxLength: 3 }),
  });
  const weighmentFields = fc.record({
    id,
    gross: kg,
    tare: kg,
    in_weight: kg,
    out_weight: kg,
    in_images: keys,
    out_images: keys,
    images: keys,
    changes: fc.array(change, { maxLength: 3 }),
  });
  const creator = fc.record({ creator_id: fc.uuid(), creator_role: role });

  fc.assert(
    fc.property(
      entryFields,
      weighmentFields,
      creator,
      fc.boolean(),
      (entry, weighment, who, plateEdited) => {
        const net = Math.max(0, weighment.gross - weighment.tare);
        const rows = [
          [automaticEntrySchema, { ...sampleAutomaticEntry, ...entry, plate_edited: plateEdited }],
          [manualEntrySchema, { ...sampleManualEntry, ...entry, ...who }],
          [
            automaticWeighmentSchema,
            { ...sampleAutomaticWeighment, ...weighment, net, plate_edited: plateEdited },
          ],
          [manualWeighmentSchema, { ...sampleManualWeighment, ...weighment, net }],
        ] as const;
        for (const [schema, row] of rows) {
          const parsed = schema.parse(row);
          assert.deepEqual(parsed, row);
          assert.deepEqual(schema.parse(parsed), parsed);
        }
        for (const recordChange of entry.changes) {
          assert.deepEqual(recordChangeSchema.parse(recordChange), recordChange);
        }
      },
    ),
    { numRuns: 200 },
  );
});
