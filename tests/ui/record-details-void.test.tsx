// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";

import { EntryDetails } from "@/components/records/details/entry-details";
import { WeighmentDetails } from "@/components/records/details/weighment-details";
import type { AutomaticEntry } from "@/schemas/entries";
import type { AutomaticWeighment } from "@/schemas/weighments";

afterEach(cleanup);

const NOTE = /plate on this record was corrected/i;

const entry = (type: AutomaticEntry["type"], plate_edited: boolean): AutomaticEntry => ({
  id: 3,
  factory_id: 1,
  center_id: 2,
  center_name: "North Gate",
  vehicle_number: "MH12AB1234",
  weight: 12000,
  type,
  weighment_id: null,
  weighment_type: null,
  linked_entry_id: null,
  linked_entry_vehicle_number: null,
  linked_entry_weight: null,
  linked_entry_center_id: null,
  linked_entry_center_name: null,
  is_linked: false,
  images: [],
  changes: [],
  created_at: "2026-01-01T10:00:00.000Z",
  updated_at: "2026-01-01T10:00:00.000Z",
  plate_edited,
  weighment: null,
});

const weighment = (
  type: AutomaticWeighment["type"],
  plate_edited: boolean,
): AutomaticWeighment => ({
  id: 7,
  factory_id: 1,
  in_entry_id: 3,
  out_entry_id: 4,
  vehicle_number: "MH12AB1234",
  gross: 20000,
  tare: 8000,
  net: 12000,
  in_weight: 20000,
  out_weight: 8000,
  type,
  in_time: "2026-01-01T10:00:00.000Z",
  out_time: "2026-01-01T11:00:00.000Z",
  in_center_id: 2,
  in_center_name: "North Gate",
  out_center_id: 2,
  out_center_name: "North Gate",
  in_images: [],
  out_images: [],
  images: [],
  changes: [],
  created_at: "2026-01-01T11:00:00.000Z",
  updated_at: "2026-01-01T11:00:00.000Z",
  plate_edited,
});

describe("entry details", () => {
  test("a void entry with an edited plate shows no plate-edited note", () => {
    render(<EntryDetails entry={entry("void", true)} mode="automatic" />);
    expect(screen.getByText("MH12AB1234")).not.toBeNull();
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  test("a non-void entry with an edited plate shows the note", () => {
    render(<EntryDetails entry={entry("in", true)} mode="automatic" />);
    expect(screen.getByText(NOTE)).not.toBeNull();
  });

  test("a non-void entry with an untouched plate shows no note", () => {
    render(<EntryDetails entry={entry("in", false)} mode="automatic" />);
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});

describe("weighment details", () => {
  test("a void weighment with an edited plate shows no plate-edited note", () => {
    render(<WeighmentDetails weighment={weighment("void", true)} mode="automatic" />);
    expect(screen.getByText("MH12AB1234")).not.toBeNull();
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  test("a non-void weighment with an edited plate shows the note", () => {
    render(<WeighmentDetails weighment={weighment("inbound", true)} mode="automatic" />);
    expect(screen.getByText(NOTE)).not.toBeNull();
  });

  test("a non-void weighment with an untouched plate shows no note", () => {
    render(<WeighmentDetails weighment={weighment("inbound", false)} mode="automatic" />);
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  test("a split weighment shows the split note and no plate-edited note", () => {
    render(<WeighmentDetails weighment={weighment("split", true)} mode="automatic" />);
    expect(screen.getByText(/split this weighment/i)).not.toBeNull();
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});
