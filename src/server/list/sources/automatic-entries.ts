// The automatic entries list, replacing automatic_entries_view (MIG/schema/05_views.sql:146-205)
// and executeAutomaticEntriesQuery (MIG/lib/api/query/entries.ts). A factory reaches its entries
// through its centers. Subqueries are fixed SQL text; no value is interpolated into them.
import { automaticEntries, automaticWeighments, centers } from "@schema";
import { count, eq, sql } from "void/db";
import { alias } from "void/schema-d1";

import { type AutomaticEntry, ENTRY_TYPES } from "@/schemas/entries";
import type { WeighmentType } from "@/schemas/weighments";

import { type ListDb, type ListSource, SEARCH_TERM } from "../engine.ts";
import { entryChangesJson, weighmentRowJson } from "./changes-sql.ts";

const wi = alias(automaticWeighments, "wi");
const wo = alias(automaticWeighments, "wo");
const lo = alias(automaticEntries, "lo");
const li = alias(automaticEntries, "li");
const lco = alias(centers, "lco");
const lci = alias(centers, "lci");

/** The active weighment this entry is paired into, from either side (split weighments ignored). */
const weighmentId = sql<number | null>`COALESCE(${wi.id}, ${wo.id})`;

const projection = {
  id: automaticEntries.id,
  factory_id: centers.factoryId,
  center_id: automaticEntries.centerId,
  center_name: centers.name,
  vehicle_number: automaticEntries.vehicleNumber,
  weight: automaticEntries.weight,
  type: automaticEntries.type,
  weighment_id: weighmentId,
  weighment_type: sql<WeighmentType | null>`COALESCE(${wi.type}, ${wo.type})`,
  linked_entry_id: sql<number | null>`COALESCE(${lo.id}, ${li.id})`,
  linked_entry_vehicle_number: sql<
    string | null
  >`COALESCE(${lo.vehicleNumber}, ${li.vehicleNumber})`,
  linked_entry_weight: sql<number | null>`COALESCE(${lo.weight}, ${li.weight})`,
  linked_entry_center_id: sql<number | null>`COALESCE(${lco.id}, ${lci.id})`,
  linked_entry_center_name: sql<string | null>`COALESCE(${lco.name}, ${lci.name})`,
  is_linked: sql<number>`${weighmentId} IS NOT NULL`,
  // Amendment F6: a plate correction on this entry or on its current weighment.
  plate_edited: sql<number>`EXISTS (SELECT 1 FROM automatic_changes pe
    WHERE pe.action = 'plate_correction'
      AND (pe.entry_id = ${automaticEntries.id} OR pe.weighment_id = ${weighmentId}))`,
  images: sql<string>`${automaticEntries.images}`,
  changes: sql<string>`${entryChangesJson("automatic", sql`${automaticEntries.id}`)}`,
  weighment: weighmentRowJson("automatic", weighmentId),
  created_at: automaticEntries.createdAt,
  updated_at: automaticEntries.updatedAt,
};

const rowsQuery = (db: ListDb) =>
  db
    .select(projection)
    .from(automaticEntries)
    .innerJoin(centers, eq(centers.id, automaticEntries.centerId))
    .leftJoin(wi, sql`${wi.inEntryId} = ${automaticEntries.id} AND ${wi.type} <> 'split'`)
    .leftJoin(wo, sql`${wo.outEntryId} = ${automaticEntries.id} AND ${wo.type} <> 'split'`)
    .leftJoin(lo, eq(lo.id, wi.outEntryId))
    .leftJoin(li, eq(li.id, wo.inEntryId))
    .leftJoin(lco, eq(lco.id, lo.centerId))
    .leftJoin(lci, eq(lci.id, li.centerId))
    .$dynamic();

type RawAutomaticEntry = Awaited<ReturnType<ReturnType<typeof rowsQuery>["all"]>>[number];

export const automaticEntriesSource: ListSource<RawAutomaticEntry, AutomaticEntry> = {
  rows: rowsQuery,
  // Only the joins a filter or search can read; the rest never change the row count.
  count: (db) =>
    db
      .select({ n: count() })
      .from(automaticEntries)
      .innerJoin(centers, eq(centers.id, automaticEntries.centerId))
      .leftJoin(wi, sql`${wi.inEntryId} = ${automaticEntries.id} AND ${wi.type} <> 'split'`)
      .leftJoin(wo, sql`${wo.outEntryId} = ${automaticEntries.id} AND ${wo.type} <> 'split'`)
      .$dynamic(),
  scope: (factoryId) => eq(centers.factoryId, factoryId),
  sortColumns: {
    id: automaticEntries.id,
    vehicle_number: automaticEntries.vehicleNumber,
    weight: automaticEntries.weight,
    type: automaticEntries.type,
    weighment_id: weighmentId,
    center_id: automaticEntries.centerId,
    center_name: centers.name,
    created_at: automaticEntries.createdAt,
    updated_at: automaticEntries.updatedAt,
  },
  defaultSort: { col: "created_at", ascending: false },
  idColumn: automaticEntries.id,
  idFilters: { id: automaticEntries.id, center_id: automaticEntries.centerId },
  enumFilters: { type: { column: automaticEntries.type, values: ENTRY_TYPES } },
  textIdFilters: {},
  textFilters: { vehicle_number: automaticEntries.vehicleNumber },
  dateColumn: automaticEntries.createdAt,
  search: {
    text: [automaticEntries.vehicleNumber, automaticEntries.type],
    integer: [automaticEntries.id, weighmentId],
    numeric: [automaticEntries.weight],
    relations: [
      (factoryId) => sql`${automaticEntries.centerId} IN (SELECT sc.id FROM centers sc
        WHERE sc.factory_id = ${factoryId} AND instr(lower(sc.name), lower(${SEARCH_TERM})) > 0)`,
    ],
  },
  toRow: ({ is_linked, plate_edited, images, changes, weighment, ...row }) => ({
    ...row,
    is_linked: is_linked === 1,
    plate_edited: plate_edited === 1,
    images: JSON.parse(images) as string[],
    changes: JSON.parse(changes) as AutomaticEntry["changes"],
    weighment: weighment === null ? null : (JSON.parse(weighment) as AutomaticEntry["weighment"]),
  }),
};
