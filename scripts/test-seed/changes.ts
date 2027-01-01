/**
 * Voids, plate corrections and a split made through the same database functions the app
 * calls, so every seeded change row matches the state of the record it describes.
 */

import { supabase } from "../supabase.ts";
import { requireId } from "./ensure-rows.ts";
import type { EntryGroup, SeededEntry } from "./entries.ts";
import type { SeededWeighmentRow } from "./weighments.ts";
import type { SeedContext } from "./types.ts";

interface ChangeStep {
  rpc: string;
  args: Record<string, unknown>;
}

/** The changeable weighments and unpaired entries of one factory, picked out by its centers. */
function forFactory(
  centerIds: number[],
  group: EntryGroup,
  weighments: SeededWeighmentRow[],
): { weighmentIds: number[]; pairedInEntryIds: number[]; standaloneIds: number[] } {
  const inCenters = (entry: SeededEntry) => centerIds.includes(entry.center_id);
  const inEntryIds = new Set(group.pairedInEntries.filter(inCenters).map((entry) => entry.id));
  // Pairs seeded with equal weights are created void, and a void or split record can't be
  // changed.
  const live = weighments.filter(
    (w) => inEntryIds.has(w.in_entry_id) && w.type !== "void" && w.type !== "split",
  );
  return {
    weighmentIds: live.map((w) => w.id),
    pairedInEntryIds: live.map((w) => w.in_entry_id),
    standaloneIds: group.standaloneEntries.filter(inCenters).map((entry) => entry.id),
  };
}

export async function seedChanges({
  ctx,
  entries,
  weighments,
}: {
  ctx: SeedContext;
  entries: { automatic: EntryGroup; manual: EntryGroup };
  weighments: { automatic: SeededWeighmentRow[]; manual: SeededWeighmentRow[] };
}): Promise<void> {
  console.log("\n📝 [6/6] Seeding Changes (voids & plate corrections via the app's RPCs)...");

  const factories = [
    {
      id: ctx.primaryFactoryId,
      centerIds: ctx.primaryCenterIds,
      admin: requireId(ctx.userMap, "admin1"),
      manager: requireId(ctx.userMap, "manager1"),
      operator: requireId(ctx.userMap, "operator1"),
      platePrefix: "MH12",
    },
    {
      id: ctx.secondaryFactoryId,
      centerIds: ctx.secondaryCenterIds,
      admin: requireId(ctx.userMap, "admin2"),
      manager: requireId(ctx.userMap, "manager2"),
      operator: requireId(ctx.userMap, "operator3"),
      platePrefix: "KA05",
    },
  ];

  const steps: ChangeStep[] = [];
  for (const factory of factories) {
    const auto = forFactory(factory.centerIds, entries.automatic, weighments.automatic);
    const manual = forFactory(factory.centerIds, entries.manual, weighments.manual);
    const base = { p_factory_id: factory.id };
    // Unique per record: a repeated plate would pair it with an earlier run's readings.
    const plate = (series: string, id: number) =>
      `${factory.platePrefix}${series}${String(id).padStart(4, "0")}`;

    steps.push(
      // An operator's one allowed correction, then an admin correcting the same weighment
      // again: two rounds of history on one record.
      {
        rpc: "correct_automatic_weighment_plate",
        args: {
          ...base,
          p_weighment_id: auto.weighmentIds[0],
          p_vehicle_number: plate("ZW", auto.weighmentIds[0]),
          p_role: "operator",
          p_actor_id: factory.operator,
          p_reason: "Camera misread the last two digits",
        },
      },
      {
        rpc: "correct_automatic_weighment_plate",
        args: {
          ...base,
          p_weighment_id: auto.weighmentIds[0],
          p_vehicle_number: plate("ZX", auto.weighmentIds[0]),
          p_role: "admin",
          p_actor_id: factory.admin,
          p_reason: "Checked against the gate pass, earlier correction was wrong",
        },
      },
      {
        rpc: "correct_automatic_entry_plate",
        args: {
          ...base,
          p_entry_id: auto.standaloneIds[0],
          p_vehicle_number: plate("ZZ", auto.standaloneIds[0]),
          p_role: "manager",
          p_actor_id: factory.manager,
          p_reason: "Plate was covered in mud, read from the photo",
        },
      },
      // Correcting a paired entry marks its weighment split: the entry gets a plate correction
      // row and its former partner a split row. The plate is unique, so neither re-pairs.
      {
        rpc: "correct_automatic_entry_plate",
        args: {
          ...base,
          p_entry_id: auto.pairedInEntryIds[2],
          p_vehicle_number: plate("ZY", auto.pairedInEntryIds[2]),
          p_role: "manager",
          p_actor_id: factory.manager,
          p_reason: "Plate read from the wrong vehicle in the queue",
        },
      },
      {
        rpc: "void_automatic_weighment",
        args: {
          ...base,
          p_weighment_id: auto.weighmentIds[1],
          p_actor_id: factory.manager,
          p_reason: "Vehicle weighed twice by mistake",
        },
      },
      {
        rpc: "void_automatic_entry",
        args: {
          ...base,
          p_entry_id: auto.standaloneIds[1],
          p_actor_id: factory.admin,
          p_reason: "Test reading taken during scale calibration",
        },
      },
      {
        rpc: "void_manual_weighment",
        args: {
          ...base,
          p_weighment_id: manual.weighmentIds[0],
          p_actor_id: factory.manager,
          p_reason: "Entered against the wrong vehicle",
        },
      },
      {
        rpc: "void_manual_entry",
        args: {
          ...base,
          p_entry_id: manual.standaloneIds[0],
          p_actor_id: factory.admin,
          p_reason: "Duplicate of an automatic reading",
        },
      },
    );
  }

  // In order: the second correction of a weighment depends on the first.
  for (const step of steps) {
    const { error } = await supabase.rpc(step.rpc, step.args);
    if (error) {
      throw new Error(`Failed to seed a change via ${step.rpc}: ${error.message}`);
    }
  }

  const [
    { count: autoCount, error: autoCountError },
    { count: manualCount, error: manualCountError },
  ] = await Promise.all([
    supabase.from("automatic_changes").select("id", { count: "exact", head: true }),
    supabase.from("manual_changes").select("id", { count: "exact", head: true }),
  ]);
  if (autoCountError) {
    throw new Error(`Failed to count automatic_changes: ${autoCountError.message}`);
  }
  if (manualCountError) {
    throw new Error(`Failed to count manual_changes: ${manualCountError.message}`);
  }
  console.log(
    `  ✓ Seeded ${autoCount ?? 0} automatic_changes and ${manualCount ?? 0} manual_changes.`,
  );
}
