import { expect, test } from "vitest";
import type { Weighment } from "../lib/schemas/weighments/schemas.ts";
import {
  partnerDirection,
  weighmentCreator,
  weighmentSide,
} from "../lib/schemas/weighments/sides.ts";

const base = {
  id: 9,
  factory_id: 1,
  in_entry_id: 11,
  out_entry_id: 12,
  vehicle_number: "OD02AB1234",
  gross: 900,
  tare: 300,
  net: 600,
  in_weight: 900,
  out_weight: 300,
  type: "inbound" as const,
  in_time: "2026-01-01T08:00:00Z",
  out_time: "2026-01-01T09:00:00Z",
  in_center_id: 3,
  in_center_name: "North",
  out_center_id: 4,
  out_center_name: "South",
  in_images: ["in.jpg"],
  out_images: ["out.jpg"],
  images: [],
  changes: [],
  created_at: "2026-01-01T09:00:00Z",
  updated_at: "2026-01-01T09:00:00Z",
  in_entry_updated_at: "2026-01-01T08:30:00Z",
  out_entry_updated_at: "2026-01-01T09:30:00Z",
};

const automatic: Weighment = {
  ...base,
  in_entry_created_at: base.in_time,
  out_entry_created_at: base.out_time,
};

const manual: Weighment = {
  ...base,
  in_creator_id: 5,
  in_creator_name: "Asha",
  in_creator_username: "asha",
  in_creator_role: "operator",
  out_creator_id: 6,
  out_creator_name: "Ravi",
  out_creator_username: "ravi",
  out_creator_role: "manager",
};

test("weighmentSide reads one reading's columns", () => {
  expect(weighmentSide(automatic, "out")).toEqual({
    entryId: 12,
    weight: 300,
    time: "2026-01-01T09:00:00Z",
    center: { id: 4, name: "South" },
    images: ["out.jpg"],
    entryUpdatedAt: "2026-01-01T09:30:00Z",
  });
});

test("partnerDirection picks the side holding the other entry", () => {
  expect(partnerDirection(automatic, 11)).toBe("out");
  expect(partnerDirection(automatic, 12)).toBe("in");
});

test("weighmentCreator names a manual reading's creator and none for automatic", () => {
  expect(weighmentCreator(manual, "out")).toEqual({
    id: 6,
    name: "Ravi",
    username: "ravi",
    role: "manager",
  });
  expect(weighmentCreator(automatic, "in")).toBeNull();
});
