import {
  automaticEntries,
  automaticWeighments,
  centers,
  factories,
  manualEntries,
  manualWeighments,
} from "@schema";
import { defineHandler } from "void";
import { requireAuth } from "void/auth";
import { count, db, desc, eq, inArray, sql, sum } from "void/db";
import { alias } from "void/schema-d1";

const RECENT = 12;

type Entries = typeof automaticEntries | typeof manualEntries;
type Weighments = typeof automaticWeighments | typeof manualWeighments;

// A factory reaches its rows through its centers, so every query filters on center_id.
function summarize(entries: Entries, weighments: Weighments, centerIds: number[]) {
  const ie = alias(entries, "ie");
  const oe = alias(entries, "oe");
  const ic = alias(centers, "ic");
  const oc = alias(centers, "oc");

  const entryCount = db
    .select({ n: count() })
    .from(entries)
    .where(inArray(entries.centerId, centerIds));

  const weighmentTotals = db
    .select({
      n: count(),
      net: sum(sql`CASE WHEN ${weighments.type} <> 'void' THEN ${weighments.net} END`).mapWith(
        Number,
      ),
    })
    .from(weighments)
    .innerJoin(ie, eq(ie.id, weighments.inEntryId))
    .where(inArray(ie.centerId, centerIds));

  const recent = db
    .select({
      id: weighments.id,
      type: weighments.type,
      gross: weighments.gross,
      tare: weighments.tare,
      net: weighments.net,
      plate: ie.vehicleNumber,
      inCenter: ic.name,
      outCenter: oc.name,
      inTime: ie.createdAt,
      outTime: oe.createdAt,
      inImages: ie.images,
      outImages: oe.images,
    })
    .from(ie)
    .innerJoin(weighments, eq(weighments.inEntryId, ie.id))
    .innerJoin(oe, eq(oe.id, weighments.outEntryId))
    .innerJoin(ic, eq(ic.id, ie.centerId))
    .innerJoin(oc, eq(oc.id, oe.centerId))
    .where(inArray(ie.centerId, centerIds))
    .orderBy(desc(ie.createdAt))
    .limit(RECENT);

  return Promise.all([entryCount, weighmentTotals, recent]).then(([[e], [w], rows]) => ({
    entries: e?.n ?? 0,
    weighments: w?.n ?? 0,
    netKg: w?.net ?? 0,
    recent: rows.map(({ inImages, outImages, ...row }) => ({
      ...row,
      photos: [...inImages, ...outImages],
    })),
  }));
}

// GET /api/dashboard: the signed-in user's factory, its centers, totals and latest weighments.
export const GET = defineHandler(async (c) => {
  const user = requireAuth(c);
  const factoryId = user.factoryId;

  const [factory] = await db
    .select({ id: factories.id, name: factories.name })
    .from(factories)
    .where(eq(factories.id, factoryId));
  if (!factory) return c.notFound();

  const centerRows = await db
    .select({ id: centers.id, name: centers.name })
    .from(centers)
    .where(eq(centers.factoryId, factoryId))
    .orderBy(centers.name);
  const centerIds = centerRows.map((r) => r.id);

  const [automatic, manual] = await Promise.all([
    summarize(automaticEntries, automaticWeighments, centerIds),
    summarize(manualEntries, manualWeighments, centerIds),
  ]);
  return { factory, centers: centerRows, automatic, manual };
});
