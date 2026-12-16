/**
 * Voids, plate corrections and a split applied the way the app applies them:
 * each change row records the entry as it was before the change, and the entry and
 * weighment rows are updated to match.
 */

import type { Row } from "../sql.ts";
import { requireUserId } from "./constants.ts";
import type { EntryGroup } from "./entries.ts";
import type {
  AutomaticEntryRow,
  ManualEntryRow,
  ManualWeighmentRow,
  SeedContext,
  WeighmentRow,
} from "./types.ts";

type Entry = AutomaticEntryRow | ManualEntryRow;
type ChangeRow = Row<"automatic_changes">;
type ManualChangeRow = Row<"manual_changes">;

/** The changeable weighments and unpaired entries of one factory, picked out by its centers. */
function forFactory<T extends Entry, W extends WeighmentRow>(
  centerIds: number[],
  group: EntryGroup<T>,
  weighments: W[],
): { weighments: W[]; standalone: T[] } {
  const inCenters = (entry: T) => centerIds.includes(entry.centerId);
  const inEntryIds = new Set(group.pairedInEntries.filter(inCenters).map((entry) => entry.id));
  return {
    // Pairs seeded with equal weights are created void, and a void or split record can't be changed.
    weighments: weighments.filter(
      (w) => inEntryIds.has(w.inEntryId) && w.type !== "void" && w.type !== "split",
    ),
    standalone: group.standaloneEntries.filter(inCenters),
  };
}

class Changes<TAction extends "void" | "plate_correction" | "split"> {
  readonly rows: (Omit<ChangeRow, "action"> & { action: TAction })[] = [];
  private readonly byId: Map<number, Entry>;
  private readonly now: string;

  constructor(entries: EntryGroup<Entry>, now: string) {
    this.byId = new Map(
      [...entries.pairedInEntries, ...entries.pairedOutEntries, ...entries.standaloneEntries].map(
        (e) => [e.id, e],
      ),
    );
    this.now = now;
  }

  private entry(id: number): Entry {
    const entry = this.byId.get(id);
    if (!entry) throw new Error(`No seeded entry ${id}`);
    return entry;
  }

  private log(
    entry: Entry,
    change: Omit<ChangeRow, "entryId" | "entryType" | "createdAt" | "action"> & { action: TAction },
  ) {
    this.rows.push({
      entryId: entry.id,
      weighmentId: change.weighmentId,
      newWeighmentId: change.newWeighmentId,
      action: change.action,
      entryType: entry.type,
      oldVehicleNumber: change.oldVehicleNumber,
      newVehicleNumber: change.newVehicleNumber,
      reason: change.reason,
      actorId: change.actorId,
      createdAt: this.now,
    });
  }

  correctWeighmentPlate(w: WeighmentRow, plate: string, actorId: string, reason: string) {
    for (const entry of [this.entry(w.inEntryId), this.entry(w.outEntryId)]) {
      if (entry.vehicleNumber === plate) continue;
      this.log(entry, {
        weighmentId: w.id,
        newWeighmentId: w.id,
        action: "plate_correction" as TAction,
        oldVehicleNumber: entry.vehicleNumber,
        newVehicleNumber: plate,
        reason,
        actorId,
      });
      Object.assign(entry, { vehicleNumber: plate, updatedAt: this.now });
    }
    Object.assign(w, { updatedAt: this.now });
  }

  /** On an unlinked entry, so nothing needs re-pairing. */
  correctEntryPlate(entry: Entry, plate: string, actorId: string, reason: string) {
    this.log(entry, {
      weighmentId: null,
      newWeighmentId: null,
      action: "plate_correction" as TAction,
      oldVehicleNumber: entry.vehicleNumber,
      newVehicleNumber: plate,
      reason,
      actorId,
    });
    Object.assign(entry, { vehicleNumber: plate, updatedAt: this.now });
  }

  /**
   * Corrects a paired in-entry to a unique plate: marks its weighment split (keeping it as
   * history), logs the plate correction on the target entry and `split` on its former partner, and
   * resets the partner to unpaired `in`.
   */
  splitWeighmentByInEntry(w: WeighmentRow, plate: string, actorId: string, reason: string) {
    const inEntry = this.entry(w.inEntryId);
    const outEntry = this.entry(w.outEntryId);
    this.log(inEntry, {
      weighmentId: w.id,
      newWeighmentId: null,
      action: "plate_correction" as TAction,
      oldVehicleNumber: inEntry.vehicleNumber,
      newVehicleNumber: plate,
      reason,
      actorId,
    });
    this.log(outEntry, {
      weighmentId: w.id,
      newWeighmentId: null,
      action: "split" as TAction,
      oldVehicleNumber: null,
      newVehicleNumber: null,
      reason,
      actorId,
    });
    Object.assign(inEntry, { vehicleNumber: plate, type: "in", updatedAt: this.now });
    Object.assign(outEntry, { type: "in", updatedAt: this.now });
    Object.assign(w, { type: "split", updatedAt: this.now });
  }

  voidWeighment(w: WeighmentRow, actorId: string, reason: string) {
    const entries = [this.entry(w.inEntryId), this.entry(w.outEntryId)];
    // Logged first, so entry_type records each entry's type before the void.
    for (const entry of entries) {
      this.log(entry, {
        weighmentId: w.id,
        newWeighmentId: w.id,
        action: "void" as TAction,
        oldVehicleNumber: null,
        newVehicleNumber: null,
        reason,
        actorId,
      });
    }
    Object.assign(w, { type: "void", updatedAt: this.now });
    for (const entry of entries) Object.assign(entry, { type: "void", updatedAt: this.now });
  }

  voidEntry(entry: Entry, actorId: string, reason: string) {
    this.log(entry, {
      weighmentId: null,
      newWeighmentId: null,
      action: "void" as TAction,
      oldVehicleNumber: null,
      newVehicleNumber: null,
      reason,
      actorId,
    });
    Object.assign(entry, { type: "void", updatedAt: this.now });
  }
}

export function applyChanges({
  ctx,
  entries,
  weighments,
}: {
  ctx: SeedContext;
  entries: { automatic: EntryGroup<AutomaticEntryRow>; manual: EntryGroup<ManualEntryRow> };
  weighments: { automatic: WeighmentRow[]; manual: ManualWeighmentRow[] };
}): { automatic: ChangeRow[]; manual: ManualChangeRow[] } {
  const now = new Date().toISOString();
  const automatic = new Changes<"void" | "plate_correction" | "split">(entries.automatic, now);
  const manual = new Changes<"void" | "plate_correction">(entries.manual, now);

  const factories = [
    {
      centerIds: ctx.primaryCenterIds,
      admin: requireUserId(ctx.userIds, "admin1"),
      manager: requireUserId(ctx.userIds, "manager1"),
      operator: requireUserId(ctx.userIds, "operator1"),
      plates: ["MH12ZZ9001", "MH12ZZ9002"],
    },
    {
      centerIds: ctx.secondaryCenterIds,
      admin: requireUserId(ctx.userIds, "admin2"),
      manager: requireUserId(ctx.userIds, "manager2"),
      operator: requireUserId(ctx.userIds, "operatorApex1"),
      plates: ["KA05ZZ9001", "KA05ZZ9002"],
    },
  ];

  for (const factory of factories) {
    const auto = forFactory(factory.centerIds, entries.automatic, weighments.automatic);
    const man = forFactory(factory.centerIds, entries.manual, weighments.manual);

    // An operator's one allowed correction, then an admin correcting the same weighment
    // again: two rounds of history on one record.
    automatic.correctWeighmentPlate(
      auto.weighments[0],
      factory.plates[0],
      factory.operator,
      "Camera misread the last two digits",
    );
    automatic.correctWeighmentPlate(
      auto.weighments[0],
      factory.plates[1],
      factory.admin,
      "Checked against the gate pass, earlier correction was wrong",
    );
    automatic.correctEntryPlate(
      auto.standalone[0],
      // Unique per entry, so the corrected entry has no other entry to pair with.
      `MH12ZZ${String(auto.standalone[0].id).padStart(4, "0")}`,
      factory.manager,
      "Plate was covered in mud, read from the photo",
    );
    // Correcting a paired entry marks its weighment split: the entry gets a plate correction row
    // and its former partner a split row. The plate is unique, so neither re-pairs.
    automatic.splitWeighmentByInEntry(
      auto.weighments[2],
      `MH12ZY${String(auto.weighments[2].inEntryId).padStart(4, "0")}`,
      factory.manager,
      "Plate read from the wrong vehicle in the queue",
    );
    automatic.voidWeighment(
      auto.weighments[1],
      factory.manager,
      "Vehicle weighed twice by mistake",
    );
    automatic.voidEntry(
      auto.standalone[1],
      factory.admin,
      "Test reading taken during scale calibration",
    );
    manual.voidWeighment(man.weighments[0], factory.manager, "Entered against the wrong vehicle");
    manual.voidEntry(man.standalone[0], factory.admin, "Duplicate of an automatic reading");
  }

  return { automatic: automatic.rows, manual: manual.rows };
}
