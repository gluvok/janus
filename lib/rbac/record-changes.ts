import type { EntryType } from "../schemas/entries/schemas.ts";
import { isRetiredRecordType, type WeighmentType } from "../schemas/weighments/schemas.ts";

export function hasTimestampBeenEdited(createdAt?: string, updatedAt?: string): boolean {
  if (!createdAt || !updatedAt) return false;
  return Date.parse(createdAt) !== Date.parse(updatedAt);
}

export interface EntryTimestamps {
  created_at: string;
  updated_at: string;
}

export interface WeighmentTimestamps extends EntryTimestamps {
  in_entry_created_at?: string;
  in_entry_updated_at?: string;
  out_entry_created_at?: string;
  out_entry_updated_at?: string;
}

/** True when an entry was changed after capture: its plate was corrected or it was voided. */
export function isEntryChanged(entry: EntryTimestamps): boolean {
  return hasTimestampBeenEdited(entry.created_at, entry.updated_at);
}

/** True when a weighment, or either of its entries, was changed after capture. */
export function isWeighmentChanged(weighment: WeighmentTimestamps): boolean {
  return (
    hasTimestampBeenEdited(weighment.created_at, weighment.updated_at) ||
    hasTimestampBeenEdited(weighment.in_entry_created_at, weighment.in_entry_updated_at) ||
    hasTimestampBeenEdited(weighment.out_entry_created_at, weighment.out_entry_updated_at)
  );
}

/** True when an automatic entry's plate was corrected; a void changes it too but is not one. */
export function isAutomaticEntryEdited(entry: EntryTimestamps & { type: EntryType }): boolean {
  return entry.type !== "void" && isEntryChanged(entry);
}

/**
 * True when an automatic weighment, or either of its entries, had its plate corrected. A void or
 * split weighment changes too, but its own badge says so.
 */
export function isAutomaticWeighmentEdited(
  weighment: WeighmentTimestamps & { type: WeighmentType },
): boolean {
  return !isRetiredRecordType(weighment.type) && isWeighmentChanged(weighment);
}
