import type { AutomaticEntry, ManualEntry } from "@/lib/schemas/entries";
import { isManualWeighment, type Weighment } from "@/lib/schemas/weighments";

/**
 * One of a weighment's two entries, rebuilt from the weighment row as the entries views would
 * return it, so its details can be shown without a second request. For a split weighment this is
 * the entry as the weighment held it, not its current pairing: the entries view never shows a
 * split weighment, and the entry's details say so.
 */
export function entryFromWeighment(
  weighment: Weighment,
  direction: "in" | "out",
): AutomaticEntry | ManualEntry {
  const isIn = direction === "in";
  const isVoid = weighment.type === "void";
  const id = isIn ? weighment.in_entry_id : weighment.out_entry_id;

  const shared = {
    id,
    factory_id: weighment.factory_id,
    center_id: isIn ? weighment.in_center_id : weighment.out_center_id,
    center_name: isIn ? weighment.in_center_name : weighment.out_center_name,
    vehicle_number: weighment.vehicle_number,
    weight: isIn ? weighment.in_weight : weighment.out_weight,
    type: isVoid ? ("void" as const) : direction,
    weighment_id: weighment.id,
    weighment_type: weighment.type,
    linked_entry_id: isIn ? weighment.out_entry_id : weighment.in_entry_id,
    weighment_created_at: weighment.created_at,
    weighment_updated_at: weighment.updated_at,
    linked_entry_created_at: isIn ? weighment.out_time : weighment.in_time,
    linked_entry_updated_at: isIn ? weighment.out_entry_updated_at : weighment.in_entry_updated_at,
    linked_entry_vehicle_number: weighment.vehicle_number,
    linked_entry_weight: isIn ? weighment.out_weight : weighment.in_weight,
    linked_entry_center_id: isIn ? weighment.out_center_id : weighment.in_center_id,
    linked_entry_center_name: isIn ? weighment.out_center_name : weighment.in_center_name,
    images: isIn ? weighment.in_images : weighment.out_images,
    changes: weighment.changes.filter((change) => change.entry_id === id),
    created_at: isIn ? weighment.in_time : weighment.out_time,
    updated_at: isIn ? weighment.in_entry_updated_at : weighment.out_entry_updated_at,
  };

  if (!isManualWeighment(weighment)) return { ...shared, weighment };

  return {
    ...shared,
    creator_id: isIn ? weighment.in_creator_id : weighment.out_creator_id,
    creator_name: isIn ? weighment.in_creator_name : weighment.out_creator_name,
    creator_username: isIn ? weighment.in_creator_username : weighment.out_creator_username,
    creator_role: isIn ? weighment.in_creator_role : weighment.out_creator_role,
    weighment,
  };
}
