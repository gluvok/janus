// The dashboard figures, replacing get_dashboard_stats (MIG/schema/07_functions.sql:941-1023):
// per capture mode, entry counts by type and weighment counts and net kg by type, over a
// factory's centers and a created_at range. Void entries and weighments fall out because only
// in/out and inbound/outbound are summed. A factory reaches its rows through its centers.
import {
  automaticEntries,
  automaticWeighments,
  centers,
  manualEntries,
  manualWeighments,
} from "@schema";
import type { db as defaultDb } from "void/db";
import { and, eq, gte, lte, type SQL, sql } from "void/db";

import type { DashboardStats, ModeStats } from "@/schemas/dashboard";

type Db = typeof defaultDb;
type Entries = typeof automaticEntries | typeof manualEntries;
type Weighments = typeof automaticWeighments | typeof manualWeighments;

/** SUM(CASE WHEN <condition> THEN <value> ELSE 0 END); 0 rather than NULL over no rows. */
const sumWhen = (condition: SQL, value: SQL | number) =>
  sql`coalesce(sum(CASE WHEN ${condition} THEN ${value} ELSE 0 END), 0)`.mapWith(Number);

async function modeStats(
  db: Db,
  entries: Entries,
  weighments: Weighments,
  factoryId: number,
  from: string,
  to: string,
): Promise<ModeStats> {
  const [[entryCounts], [weighmentTotals]] = await Promise.all([
    db
      .select({
        inEntries: sumWhen(eq(entries.type, "in"), 1),
        outEntries: sumWhen(eq(entries.type, "out"), 1),
      })
      .from(entries)
      .innerJoin(centers, eq(centers.id, entries.centerId))
      .where(
        and(
          eq(centers.factoryId, factoryId),
          gte(entries.createdAt, from),
          lte(entries.createdAt, to),
        ),
      )
      .all(),
    db
      .select({
        inbound: sumWhen(eq(weighments.type, "inbound"), 1),
        outbound: sumWhen(eq(weighments.type, "outbound"), 1),
        inboundNet: sumWhen(eq(weighments.type, "inbound"), sql`${weighments.net}`),
        outboundNet: sumWhen(eq(weighments.type, "outbound"), sql`${weighments.net}`),
      })
      .from(weighments)
      .innerJoin(entries, eq(entries.id, weighments.inEntryId))
      .innerJoin(centers, eq(centers.id, entries.centerId))
      .where(
        and(
          eq(centers.factoryId, factoryId),
          gte(weighments.createdAt, from),
          lte(weighments.createdAt, to),
        ),
      )
      .all(),
  ]);
  return {
    inEntries: entryCounts?.inEntries ?? 0,
    outEntries: entryCounts?.outEntries ?? 0,
    inbound: weighmentTotals?.inbound ?? 0,
    outbound: weighmentTotals?.outbound ?? 0,
    inboundNet: weighmentTotals?.inboundNet ?? 0,
    outboundNet: weighmentTotals?.outboundNet ?? 0,
  };
}

/** Stored timestamps are UTC ISO text with milliseconds, so compare in that form. */
const asStoredInstant = (instant: string) => new Date(instant).toISOString();

/**
 * Activity totals for `factoryId` (from the verified session) between two instants, inclusive.
 * `from` and `to` are validated by statsQuerySchema (an ISO instant with or without an offset).
 */
export async function getDashboardStats(
  db: Db,
  factoryId: number,
  from: string,
  to: string,
): Promise<DashboardStats> {
  const [start, end] = [asStoredInstant(from), asStoredInstant(to)];
  const [automatic, manual] = await Promise.all([
    modeStats(db, automaticEntries, automaticWeighments, factoryId, start, end),
    modeStats(db, manualEntries, manualWeighments, factoryId, start, end),
  ]);
  const both = (pick: (stats: ModeStats) => number) => pick(automatic) + pick(manual);
  return {
    automatic,
    manual,
    totals: {
      entries: both((s) => s.inEntries + s.outEntries),
      weighments: both((s) => s.inbound + s.outbound),
      net: both((s) => s.inboundNet + s.outboundNet),
    },
  };
}
