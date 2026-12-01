/**
 * @file scripts/test-seed/changelogs.ts
 * @description Voids and plate corrections made through the same database functions the app
 * calls, so every seeded changelog row matches the state of the record it describes.
 */

import { supabase } from "../supabase.ts";
import type { EntryGroup, SeededAutomaticEntry, SeededManualEntry } from "./entries.ts";
import type { SeededWeighmentRow } from "./weighments.ts";
import type { SeedContext } from "./types.ts";

interface ChangeStep {
  rpc: string;
  args: Record<string, unknown>;
}

function requireUserId(userMap: Map<string, number>, username: string): number {
  const id = userMap.get(username);
  if (id === undefined) {
    throw new Error(`Missing required seeded user '${username}' in userMap.`);
  }
  return id;
}

/** The changeable weighments and unpaired entries of one factory, picked out by its centers. */
function forFactory<T extends { id: number; center_id: number }>(
  centerIds: number[],
  group: EntryGroup<T>,
  weighments: SeededWeighmentRow[],
): { weighmentIds: number[]; standaloneIds: number[] } {
  const inCenters = (entry: T) => centerIds.includes(entry.center_id);
  const inEntryIds = new Set(group.pairedInEntries.filter(inCenters).map((entry) => entry.id));
  return {
    // Pairs seeded with equal weights are created void, and a void record can't be changed.
    weighmentIds: weighments
      .filter((w) => inEntryIds.has(w.in_entry_id) && w.type !== "void")
      .map((w) => w.id),
    standaloneIds: group.standaloneEntries.filter(inCenters).map((entry) => entry.id),
  };
}

export async function seedChangelogs({
  ctx,
  entries,
  weighments,
}: {
  ctx: SeedContext;
  entries: {
    automatic: EntryGroup<SeededAutomaticEntry>;
    manual: EntryGroup<SeededManualEntry>;
  };
  weighments: { automatic: SeededWeighmentRow[]; manual: SeededWeighmentRow[] };
}): Promise<void> {
  console.log("\n📝 [6/6] Seeding Changelogs (voids & plate corrections via the app's RPCs)...");

  const factories = [
    {
      id: ctx.primaryFactoryId,
      centerIds: ctx.primaryCenterIds,
      admin: requireUserId(ctx.userMap, "admin1"),
      manager: requireUserId(ctx.userMap, "manager1"),
      operator: requireUserId(ctx.userMap, "operator1"),
      plates: ["MH12ZZ9001", "MH12ZZ9002"],
    },
    {
      id: ctx.secondaryFactoryId,
      centerIds: ctx.secondaryCenterIds,
      admin: requireUserId(ctx.userMap, "admin2"),
      manager: requireUserId(ctx.userMap, "manager2"),
      operator: requireUserId(ctx.userMap, "operatorApex1"),
      plates: ["KA05ZZ9001", "KA05ZZ9002"],
    },
  ];

  const steps: ChangeStep[] = [];
  for (const factory of factories) {
    const auto = forFactory(factory.centerIds, entries.automatic, weighments.automatic);
    const manual = forFactory(factory.centerIds, entries.manual, weighments.manual);
    const base = { p_factory_id: factory.id };

    steps.push(
      // An operator's one allowed correction, then an admin correcting the same weighment
      // again: two rounds of history on one record.
      {
        rpc: "correct_automatic_weighment_plate",
        args: {
          ...base,
          p_weighment_id: auto.weighmentIds[0],
          p_vehicle_number: factory.plates[0],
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
          p_vehicle_number: factory.plates[1],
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
          // Unique per entry: a repeated plate would pair it with an earlier run's entry.
          p_vehicle_number: `MH12ZZ${String(auto.standaloneIds[0]).padStart(4, "0")}`,
          p_role: "manager",
          p_actor_id: factory.manager,
          p_reason: "Plate was covered in mud, read from the photo",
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
      throw new Error(`Failed to seed a changelog via ${step.rpc}: ${error.message}`);
    }
  }

  const [{ count: autoCount }, { count: manualCount }] = await Promise.all([
    supabase.from("automatic_changelogs").select("id", { count: "exact", head: true }),
    supabase.from("manual_changelogs").select("id", { count: "exact", head: true }),
  ]);
  console.log(
    `  ✓ Seeded ${autoCount ?? 0} automatic_changelogs and ${manualCount ?? 0} manual_changelogs.`,
  );
}
