import type { AutomaticEntry, ManualEntry } from "../../lib/schemas/entries/index.ts";
import type { AutomaticWeighment, ManualWeighment } from "../../lib/schemas/weighments/index.ts";
import { UNLINKED_ENTRY } from "../validation/fixtures.ts";

// Rows as the factory API's views return them, for one paired weighment and its entries.

export const change = {
  id: 1,
  entry_id: 901,
  weighment_id: 412,
  new_weighment_id: 412,
  action: "plate_correction" as const,
  entry_type: "in" as const,
  old_vehicle_number: "OD02AB1284",
  new_vehicle_number: "OD02AB1234",
  reason: "Camera misread the plate",
  actor_id: 5,
  actor_name: "Asha",
  actor_username: "asha",
  actor_role: "manager" as const,
  created_at: "2026-12-14T06:01:00+00:00",
};

export const automaticWeighment: AutomaticWeighment = {
  id: 412,
  factory_id: 7,
  in_entry_id: 901,
  out_entry_id: 917,
  vehicle_number: "OD02AB1234",
  gross: 18450,
  tare: 7210,
  net: 11240,
  in_weight: 18450,
  out_weight: 7210,
  type: "inbound",
  in_time: "2026-12-14T04:12:09+00:00",
  out_time: "2026-12-14T05:40:51+00:00",
  in_center_id: 3,
  in_center_name: "North Gate",
  out_center_id: 4,
  out_center_name: "South Gate",
  in_images: ["https://img/in.jpg"],
  out_images: ["https://img/out.jpg"],
  images: ["https://img/in.jpg", "https://img/out.jpg"],
  changes: [change],
  created_at: "2026-12-14T05:40:51+00:00",
  updated_at: "2026-12-14T06:01:00+00:00",
  in_entry_created_at: "2026-12-14T04:12:09+00:00",
  in_entry_updated_at: "2026-12-14T04:12:09+00:00",
  out_entry_created_at: "2026-12-14T05:40:51+00:00",
  out_entry_updated_at: "2026-12-14T05:40:51+00:00",
};

// The manual view has no *_entry_created_at columns, and its schema is strict.
const {
  in_entry_created_at: _inEntryCreatedAt,
  out_entry_created_at: _outEntryCreatedAt,
  ...weighmentColumns
} = automaticWeighment;

export const manualWeighment: ManualWeighment = {
  ...weighmentColumns,
  in_creator_id: 9,
  in_creator_name: "Ravi Kumar",
  in_creator_username: "ravi",
  in_creator_role: "operator",
  out_creator_id: 10,
  out_creator_name: "Mina",
  out_creator_username: "mina",
  out_creator_role: "manager",
};

export const automaticEntry: AutomaticEntry = {
  id: 917,
  factory_id: 7,
  center_id: 4,
  center_name: "South Gate",
  vehicle_number: "OD02AB1234",
  weight: 7210,
  type: "out",
  weighment_id: 412,
  weighment_type: "inbound",
  linked_entry_id: 901,
  weighment_created_at: "2026-12-14T05:40:51+00:00",
  weighment_updated_at: "2026-12-14T06:01:00+00:00",
  linked_entry_created_at: "2026-12-14T04:12:09+00:00",
  linked_entry_updated_at: "2026-12-14T04:12:09+00:00",
  linked_entry_vehicle_number: "OD02AB1234",
  linked_entry_weight: 18450,
  linked_entry_center_id: 3,
  linked_entry_center_name: "North Gate",
  images: ["https://img/out.jpg"],
  changes: [],
  created_at: "2026-12-14T05:40:51+00:00",
  updated_at: "2026-12-14T05:40:51+00:00",
  weighment: automaticWeighment,
};

export const unpairedManualEntry: ManualEntry = {
  ...automaticEntry,
  ...UNLINKED_ENTRY,
  type: "in",
  creator_id: 9,
  creator_name: "Ravi Kumar",
  creator_username: "ravi",
  creator_role: "operator",
  weighment: null,
};
