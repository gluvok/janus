import { describe, expect, it } from "vitest";

import { entryFromWeighment } from "@/components/weighments/entry-from-weighment";
import {
  automaticEntrySchema,
  manualEntrySchema,
  isManualEntry,
  type AutomaticEntry,
} from "@/schemas/entries";
import type { AutomaticWeighment, ManualWeighment } from "@/schemas/weighments";

const change = (entry_id: number) => ({
  id: entry_id * 10,
  entry_id,
  weighment_id: 7,
  new_weighment_id: null,
  action: "plate_correction" as const,
  entry_type: "in" as const,
  old_vehicle_number: "MH12AB1234",
  new_vehicle_number: "MH12AB9999",
  reason: "Camera misread the digits.",
  actor_id: "user-1",
  actor_name: "Asha",
  actor_username: "asha",
  actor_role: "admin" as const,
  created_at: "2026-01-02T10:00:00.000Z",
});

const base = {
  id: 7,
  factory_id: 1,
  in_entry_id: 11,
  out_entry_id: 12,
  vehicle_number: "MH12AB1234",
  gross: 9000,
  tare: 4000,
  net: 5000,
  in_weight: 9000,
  out_weight: 4000,
  type: "inbound" as const,
  in_time: "2026-01-01T08:00:00.000Z",
  out_time: "2026-01-01T09:00:00.000Z",
  in_center_id: 3,
  in_center_name: "North gate",
  out_center_id: 4,
  out_center_name: "South gate",
  in_images: ["in-1.jpg"],
  out_images: ["out-1.jpg", "out-2.jpg"],
  images: ["in-1.jpg", "out-1.jpg", "out-2.jpg"],
  changes: [change(11), change(12)],
  created_at: "2026-01-01T09:00:00.000Z",
  updated_at: "2026-01-02T10:00:00.000Z",
};

const automatic: AutomaticWeighment = { ...base, plate_edited: true };
const manual: ManualWeighment = {
  ...base,
  in_creator_id: "user-in",
  in_creator_name: "Ines",
  in_creator_username: "ines",
  in_creator_role: "operator",
  out_creator_id: "user-out",
  out_creator_name: "Omar",
  out_creator_username: "omar",
  out_creator_role: "manager",
};

describe("entryFromWeighment, automatic weighment", () => {
  it("builds the in side from the in columns and links to the out side", () => {
    const entry = entryFromWeighment(automatic, "in") as AutomaticEntry;

    expect(entry).toMatchObject({
      id: 11,
      type: "in",
      center_id: 3,
      center_name: "North gate",
      weight: 9000,
      images: ["in-1.jpg"],
      created_at: automatic.in_time,
      weighment_id: 7,
      weighment_type: "inbound",
      linked_entry_id: 12,
      linked_entry_weight: 4000,
      linked_entry_center_id: 4,
      linked_entry_center_name: "South gate",
      linked_entry_vehicle_number: "MH12AB1234",
      is_linked: true,
      plate_edited: true,
    });
    expect(entry.weighment).toBe(automatic);
  });

  it("builds the out side from the out columns and links to the in side", () => {
    const entry = entryFromWeighment(automatic, "out");

    expect(entry).toMatchObject({
      id: 12,
      type: "out",
      center_id: 4,
      center_name: "South gate",
      weight: 4000,
      images: ["out-1.jpg", "out-2.jpg"],
      created_at: automatic.out_time,
      linked_entry_id: 11,
      linked_entry_weight: 9000,
      linked_entry_center_id: 3,
      linked_entry_center_name: "North gate",
    });
  });

  it("keeps only the changes made to that side's entry", () => {
    expect(entryFromWeighment(automatic, "in").changes.map((c) => c.entry_id)).toEqual([11]);
    expect(entryFromWeighment(automatic, "out").changes.map((c) => c.entry_id)).toEqual([12]);
  });

  it("marks both sides void when the weighment is void", () => {
    const voided = { ...automatic, type: "void" as const };

    expect(entryFromWeighment(voided, "in")).toMatchObject({
      type: "void",
      weighment_type: "void",
    });
    expect(entryFromWeighment(voided, "out")).toMatchObject({ type: "void" });
  });

  it("returns a row the automatic entry schema accepts, for both sides", () => {
    for (const direction of ["in", "out"] as const) {
      expect(automaticEntrySchema.safeParse(entryFromWeighment(automatic, direction)).success).toBe(
        true,
      );
    }
  });
});

describe("entryFromWeighment, manual weighment", () => {
  it("takes each side's creator from its own creator columns", () => {
    const inEntry = entryFromWeighment(manual, "in");
    const outEntry = entryFromWeighment(manual, "out");

    expect(isManualEntry(inEntry) && inEntry.creator_id).toBe("user-in");
    expect(isManualEntry(inEntry) && inEntry.creator_role).toBe("operator");
    expect(isManualEntry(outEntry) && outEntry.creator_name).toBe("Omar");
    expect(isManualEntry(outEntry) && outEntry.creator_username).toBe("omar");
  });

  it("returns a row the manual entry schema accepts, for both sides", () => {
    for (const direction of ["in", "out"] as const) {
      expect(manualEntrySchema.safeParse(entryFromWeighment(manual, direction)).success).toBe(true);
    }
  });

  it("carries no plate_edited flag", () => {
    expect("plate_edited" in entryFromWeighment(manual, "in")).toBe(false);
  });
});
