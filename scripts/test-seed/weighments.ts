/**
 * Completed weighments pairing each in-entry with its out-entry. gross, tare and type are
 * computed here, as the app does when it pairs entries: the heavier reading is gross, and
 * equal readings make the weighment and both of its entries void.
 */

import type { EntryGroup } from "./entries.ts";
import type { AutomaticEntryRow, ManualEntryRow, ManualWeighmentRow } from "./types.ts";

export function pairEntries(
  group: EntryGroup<AutomaticEntryRow | ManualEntryRow>,
  firstId = 1,
): ManualWeighmentRow[] {
  const { pairedInEntries: ins, pairedOutEntries: outs } = group;
  if (ins.length !== outs.length) {
    throw new Error(`Mismatched pairs: ${ins.length} in-entries vs ${outs.length} out-entries`);
  }

  return ins.map((inEntry, i) => {
    const outEntry = outs[i];
    const inWeight = inEntry.weight;
    const outWeight = outEntry.weight;
    const type = inWeight > outWeight ? "inbound" : inWeight < outWeight ? "outbound" : "void";
    if (type === "void") {
      inEntry.type = "void";
      outEntry.type = "void";
    }
    return {
      id: firstId + i,
      inEntryId: inEntry.id,
      outEntryId: outEntry.id,
      gross: Math.max(inWeight, outWeight),
      tare: Math.min(inWeight, outWeight),
      type,
      // The weighment completes when the vehicle leaves.
      createdAt: outEntry.createdAt,
      updatedAt: outEntry.createdAt,
    };
  });
}
