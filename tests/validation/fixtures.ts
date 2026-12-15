import { MAX_WEIGHT_KG } from "@/schemas/weighments";

/** Valid rows and bounds shared by the schema tests. */

export const INT32_MAX = 2_147_483_647;
export const INT32_OVERFLOW = INT32_MAX + 1;
export const isoNow = "2026-11-30T10:00:00.000Z";

/** User ids are text (Better Auth `user.id`), never integers. */
export const USER_ID = "0197a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
export const OTHER_USER_ID = "0197a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c";

/** R2 object keys: `<factoryId>/<uuid>.<ext>`. */
export const photoKeys = ["1/0197a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5d.jpg"];

// Fields both entry modes share. Only automatic rows carry plate_edited, only manual rows carry
// the creator.
const baseEntry = {
  id: INT32_MAX,
  factory_id: INT32_MAX,
  center_id: INT32_MAX,
  center_name: "North Gate",
  vehicle_number: "MH12AB1028",
  weight: MAX_WEIGHT_KG,
  type: "in" as const,
  weighment_id: INT32_MAX,
  weighment_type: "inbound" as const,
  linked_entry_id: INT32_MAX,
  linked_entry_vehicle_number: "MH12AB1028",
  linked_entry_weight: MAX_WEIGHT_KG,
  linked_entry_center_id: 2,
  linked_entry_center_name: "South Gate",
  is_linked: true,
  images: photoKeys,
  changelogs: [],
  created_at: isoNow,
  updated_at: isoNow,
  weighment: null,
};

export const sampleAutomaticEntry = { ...baseEntry, plate_edited: false };

export const sampleManualEntry = {
  ...baseEntry,
  creator_id: USER_ID,
  creator_name: "Jane Doe",
  creator_username: "jane_op",
  creator_role: "operator" as const,
};

const baseWeighment = {
  id: INT32_MAX,
  factory_id: INT32_MAX,
  in_entry_id: INT32_MAX,
  out_entry_id: INT32_MAX,
  vehicle_number: "MH12AB1028",
  in_time: isoNow,
  out_time: isoNow,
  in_center_id: INT32_MAX,
  in_center_name: "North Gate",
  out_center_id: INT32_MAX,
  out_center_name: "South Gate",
  in_images: photoKeys,
  out_images: [],
  images: photoKeys,
  changelogs: [],
  created_at: isoNow,
  updated_at: isoNow,
};

export const sampleAutomaticWeighment = {
  ...baseWeighment,
  gross: MAX_WEIGHT_KG,
  tare: MAX_WEIGHT_KG,
  net: 0,
  in_weight: MAX_WEIGHT_KG,
  out_weight: MAX_WEIGHT_KG,
  type: "void" as const,
  plate_edited: true,
};

export const sampleManualWeighment = {
  ...baseWeighment,
  gross: MAX_WEIGHT_KG,
  tare: 1,
  net: MAX_WEIGHT_KG - 1,
  in_weight: MAX_WEIGHT_KG,
  out_weight: 1,
  type: "inbound" as const,
  in_creator_id: USER_ID,
  in_creator_name: "Jane Doe",
  in_creator_username: "jane_op",
  in_creator_role: "operator" as const,
  out_creator_id: OTHER_USER_ID,
  out_creator_name: "John Roe",
  out_creator_username: "john_mgr",
  out_creator_role: "manager" as const,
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
