import { MAX_WEIGHT } from "../../lib/validation/weights.ts";

/** Valid rows and bounds shared by the schema tests. */

export const INT32_MAX = 2_147_483_647;
export const INT32_OVERFLOW = INT32_MAX + 1;
export const isoNow = "2026-11-30T10:00:00.000Z";

export const sampleAutomaticEntry = {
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

export const sampleManualEntry = {
  ...sampleAutomaticEntry,
  creator_id: INT32_MAX,
  creator_name: "Jane Doe",
  creator_username: "jane_op",
  creator_role: "operator" as const,
};

export const sampleAutomaticWeighment = {
  id: INT32_MAX,
  factory_id: INT32_MAX,
  in_entry_id: INT32_MAX,
  out_entry_id: INT32_MAX,
  vehicle_number: "MH12AB1028",
  gross: MAX_WEIGHT,
  tare: MAX_WEIGHT,
  net: 0,
  in_weight: MAX_WEIGHT,
  out_weight: MAX_WEIGHT,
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

export const sampleManualWeighment = {
  id: INT32_MAX,
  factory_id: INT32_MAX,
  in_entry_id: INT32_MAX,
  out_entry_id: INT32_MAX,
  vehicle_number: "MH12AB1028",
  gross: MAX_WEIGHT,
  tare: 0,
  net: MAX_WEIGHT,
  in_weight: MAX_WEIGHT,
  out_weight: 0.01,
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
  in_entry_updated_at: isoNow,
  out_entry_updated_at: isoNow,
  created_at: isoNow,
  updated_at: isoNow,
};

/** A valid manual weighment form, before the schema normalizes its plate. */
export const manualWeighment = {
  vehicle_number: " mh12 ab 1234 ",
  in_center_id: 1,
  out_center_id: 2,
  in_weight: 25000,
  out_weight: 9000,
  in_images: [],
  out_images: [],
};

/** A JPEG file of the given size in bytes. */
export const jpeg = (bytes: number) =>
  new File([new Uint8Array(bytes)], "p.jpg", { type: "image/jpeg" });
