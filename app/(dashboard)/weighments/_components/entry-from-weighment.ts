import type { AutomaticEntry, ManualEntry } from "@/lib/schemas/entries";
import { userReference } from "@/lib/schemas/users";
import { isManualWeighment, type Weighment } from "@/lib/schemas/weighments";
import { weighmentSide, type Direction } from "@/lib/schemas/weighments/sides";

/**
 * One of a weighment's two entries, rebuilt from the weighment row as the entries views would
 * return it, so its details can be shown without a second request. For a split weighment this is
 * the entry as the weighment held it, not its current pairing: the entries view never shows a
 * split weighment, and the entry's details say so.
 */
export function entryFromWeighment(
  weighment: Weighment,
  direction: Direction,
): AutomaticEntry | ManualEntry {
  const side = weighmentSide(weighment, direction);
  const partner = weighmentSide(weighment, direction === "in" ? "out" : "in");

  const shared = {
    id: side.entryId,
    factory_id: weighment.factory_id,
    center_id: side.center.id,
    center_name: side.center.name,
    vehicle_number: weighment.vehicle_number,
    weight: side.weight,
    type: weighment.type === "void" ? ("void" as const) : direction,
    weighment_id: weighment.id,
    weighment_type: weighment.type,
    linked_entry_id: partner.entryId,
    weighment_created_at: weighment.created_at,
    weighment_updated_at: weighment.updated_at,
    linked_entry_created_at: partner.time,
    linked_entry_updated_at: partner.entryUpdatedAt,
    linked_entry_vehicle_number: weighment.vehicle_number,
    linked_entry_weight: partner.weight,
    linked_entry_center_id: partner.center.id,
    linked_entry_center_name: partner.center.name,
    images: side.images,
    changes: weighment.changes.filter((change) => change.entry_id === side.entryId),
    created_at: side.time,
    updated_at: side.entryUpdatedAt,
  };

  if (!isManualWeighment(weighment)) return { ...shared, weighment };

  const creator = userReference(weighment, `${direction}_creator`);
  return {
    ...shared,
    creator_id: creator.id,
    creator_name: creator.name,
    creator_username: creator.username,
    creator_role: creator.role,
    weighment,
  };
}
