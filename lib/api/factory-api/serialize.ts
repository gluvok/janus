import "server-only";
import type { RecordChange } from "@/lib/schemas/changes/record-change";
import { isManualEntry, type Entry } from "@/lib/schemas/entries";
import { isManualWeighment, type Weighment } from "@/lib/schemas/weighments";
import type { UserRole } from "@/lib/schemas/users";
import type { OperationalMode } from "@/lib/rbac";

/** A staff member as the factory's systems see them: no ids or usernames. */
interface Person {
  name: string;
  role: UserRole;
}

const person = (name: string, role: UserRole): Person => ({ name, role });

/** One reading on the scale, the same shape wherever the API shows one. */
interface Reading {
  id: number;
  time: string;
  weight: number;
  center: { id: number; name: string };
  images: string[];
  /** Who typed the reading in; null for automatic readings. */
  entered_by: Person | null;
}

export interface PublicChange {
  action: RecordChange["action"];
  entry_id: number;
  /** The weighment the entry was in before the change; null when it was unpaired. */
  weighment_id: number | null;
  /**
   * The weighment the entry is in after the change; null when it is unpaired. Equals
   * weighment_id for a weighment-level change. A plate correction on a paired entry marks its
   * old weighment split (type "split") and may pair the entry into a new one.
   */
  new_weighment_id: number | null;
  entry_type: RecordChange["entry_type"];
  old_vehicle_number: string | null;
  new_vehicle_number: string | null;
  reason: string;
  actor: Person;
  created_at: string;
}

interface Timestamps {
  created_at: string;
  /**
   * The last time staff changed the record: a plate correction or a void, and for a weighment also
   * a split. Splitting a weighment doesn't touch its entries' updated_at; their changes show it.
   */
  updated_at: string;
}

interface PublicWeighmentBody {
  id: number;
  mode: OperationalMode;
  type: Weighment["type"];
  vehicle_number: string;
  gross: number;
  tare: number;
  net: number;
  in: Reading;
  out: Reading;
}

export interface PublicWeighment extends PublicWeighmentBody, Timestamps {
  changes: PublicChange[];
}

export interface PublicEntry extends Timestamps {
  id: number;
  mode: OperationalMode;
  type: Entry["type"];
  vehicle_number: string;
  weight: number;
  center: { id: number; name: string };
  images: string[];
  entered_by: Person | null;
  /** The weighment pairing this entry, null when unpaired; its history is in the weighments list. */
  weighment: (PublicWeighmentBody & Timestamps) | null;
  changes: PublicChange[];
}

function toPublicChange(change: RecordChange): PublicChange {
  return {
    action: change.action,
    entry_id: change.entry_id,
    weighment_id: change.weighment_id,
    new_weighment_id: change.new_weighment_id,
    entry_type: change.entry_type,
    old_vehicle_number: change.old_vehicle_number,
    new_vehicle_number: change.new_vehicle_number,
    reason: change.reason,
    actor: person(change.actor_name, change.actor_role),
    created_at: change.created_at,
  };
}

const timestamps = (row: Timestamps): Timestamps => ({
  created_at: row.created_at,
  updated_at: row.updated_at,
});

function toWeighmentBody(row: Weighment, mode: OperationalMode): PublicWeighmentBody {
  const manual = isManualWeighment(row) ? row : null;
  return {
    id: row.id,
    mode,
    type: row.type,
    vehicle_number: row.vehicle_number,
    gross: row.gross,
    tare: row.tare,
    net: row.net,
    in: {
      id: row.in_entry_id,
      time: row.in_time,
      weight: row.in_weight,
      center: { id: row.in_center_id, name: row.in_center_name },
      images: row.in_images,
      entered_by: manual && person(manual.in_creator_name, manual.in_creator_role),
    },
    out: {
      id: row.out_entry_id,
      time: row.out_time,
      weight: row.out_weight,
      center: { id: row.out_center_id, name: row.out_center_name },
      images: row.out_images,
      entered_by: manual && person(manual.out_creator_name, manual.out_creator_role),
    },
  };
}

export function toPublicWeighment(row: Weighment, mode: OperationalMode): PublicWeighment {
  return {
    ...toWeighmentBody(row, mode),
    changes: row.changes.map(toPublicChange),
    ...timestamps(row),
  };
}

export function toPublicEntry(row: Entry, mode: OperationalMode): PublicEntry {
  return {
    id: row.id,
    mode,
    type: row.type,
    vehicle_number: row.vehicle_number,
    weight: row.weight,
    center: { id: row.center_id, name: row.center_name },
    images: row.images,
    entered_by: isManualEntry(row) ? person(row.creator_name, row.creator_role) : null,
    weighment: row.weighment && {
      ...toWeighmentBody(row.weighment, mode),
      ...timestamps(row.weighment),
    },
    changes: row.changes.map(toPublicChange),
    ...timestamps(row),
  };
}
