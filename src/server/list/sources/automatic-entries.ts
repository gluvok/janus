// The automatic entries list, replacing automatic_entries_view (MIG/schema/05_views.sql:146-205)
// and executeAutomaticEntriesQuery (MIG/lib/api/query/entries.ts). A factory reaches its entries
// through its centers. Subqueries are fixed SQL text; no value is interpolated into them.
import { automaticEntries, automaticWeighments, centers } from "@schema";
import { count, eq, type SQL, sql } from "void/db";
import { alias } from "void/schema-d1";

import { type AutomaticEntry, ENTRY_TYPES } from "@/schemas/entries";

import { type ListDb, type ListSource, SEARCH_TERM } from "../engine.ts";

const wi = alias(automaticWeighments, "wi");
const wo = alias(automaticWeighments, "wo");
const lo = alias(automaticEntries, "lo");
const li = alias(automaticEntries, "li");
const lco = alias(centers, "lco");
const lci = alias(centers, "lci");

/** The weighment this entry is paired into, from either side. */
const weighmentId = sql<number | null>`COALESCE(${wi.id}, ${wo.id})`;

/** JSON array of the changelogs of the given entry ids, newest first, with the actor. */
const changelogsOf = (entryIds: SQL) => sql`(SELECT json_group_array(json(obj)) FROM (
  SELECT json_object('id', l.id, 'entry_id', l.entry_id, 'weighment_id', l.weighment_id,
    'action', l.action, 'entry_type', l.entry_type, 'old_vehicle_number', l.old_vehicle_number,
    'new_vehicle_number', l.new_vehicle_number, 'reason', l.reason, 'actor_id', l.actor_id,
    'actor_name', u.name, 'actor_username', u.username, 'actor_role', u.role,
    'created_at', l.created_at) AS obj
  FROM automatic_changelogs l JOIN "user" u ON u.id = l.actor_id
  WHERE l.entry_id IN (${entryIds})
  ORDER BY l.created_at DESC, l.id DESC))`;

/** JSON object of the paired weighment, as automaticWeighmentSchema reads it; null if unpaired. */
const weighmentJson = sql<string | null>`(SELECT json_object(
    'id', w.id, 'factory_id', ic.factory_id, 'in_entry_id', w.in_entry_id,
    'out_entry_id', w.out_entry_id, 'vehicle_number', ie.vehicle_number, 'gross', w.gross,
    'tare', w.tare, 'net', w.net, 'in_weight', ie.weight, 'out_weight', oe.weight, 'type', w.type,
    'in_time', ie.created_at, 'out_time', oe.created_at, 'in_center_id', ie.center_id,
    'in_center_name', ic.name, 'out_center_id', oe.center_id, 'out_center_name', oc.name,
    'in_images', json(ie.images), 'out_images', json(oe.images),
    'images', json((SELECT json_group_array(value) FROM (
      SELECT value FROM json_each(ie.images) UNION ALL SELECT value FROM json_each(oe.images)))),
    'changelogs', json(${changelogsOf(sql`w.in_entry_id, w.out_entry_id`)}),
    'created_at', w.created_at, 'updated_at', w.updated_at,
    'plate_edited', json(CASE WHEN EXISTS (SELECT 1 FROM automatic_changelogs pw
      WHERE pw.action = 'plate_correction'
        AND (pw.entry_id IN (w.in_entry_id, w.out_entry_id) OR pw.weighment_id = w.id))
      THEN 'true' ELSE 'false' END))
  FROM automatic_weighments w
  JOIN automatic_entries ie ON ie.id = w.in_entry_id JOIN centers ic ON ic.id = ie.center_id
  JOIN automatic_entries oe ON oe.id = w.out_entry_id JOIN centers oc ON oc.id = oe.center_id
  WHERE w.id = ${weighmentId})`;

const projection = {
  id: automaticEntries.id,
  factory_id: centers.factoryId,
  center_id: automaticEntries.centerId,
  center_name: centers.name,
  vehicle_number: automaticEntries.vehicleNumber,
  weight: automaticEntries.weight,
  type: automaticEntries.type,
  weighment_id: weighmentId,
  weighment_type: sql<"inbound" | "outbound" | "void" | null>`COALESCE(${wi.type}, ${wo.type})`,
  linked_entry_id: sql<number | null>`COALESCE(${lo.id}, ${li.id})`,
  linked_entry_vehicle_number: sql<
    string | null
  >`COALESCE(${lo.vehicleNumber}, ${li.vehicleNumber})`,
  linked_entry_weight: sql<number | null>`COALESCE(${lo.weight}, ${li.weight})`,
  linked_entry_center_id: sql<number | null>`COALESCE(${lco.id}, ${lci.id})`,
  linked_entry_center_name: sql<string | null>`COALESCE(${lco.name}, ${lci.name})`,
  is_linked: sql<number>`${weighmentId} IS NOT NULL`,
  // Amendment F6: a plate correction on this entry or on its current weighment.
  plate_edited: sql<number>`EXISTS (SELECT 1 FROM automatic_changelogs pe
    WHERE pe.action = 'plate_correction'
      AND (pe.entry_id = ${automaticEntries.id} OR pe.weighment_id = ${weighmentId}))`,
  images: sql<string>`${automaticEntries.images}`,
  changelogs: sql<string>`${changelogsOf(sql`${automaticEntries.id}`)}`,
  weighment: weighmentJson,
  created_at: automaticEntries.createdAt,
  updated_at: automaticEntries.updatedAt,
};

const rowsQuery = (db: ListDb) =>
  db
    .select(projection)
    .from(automaticEntries)
    .innerJoin(centers, eq(centers.id, automaticEntries.centerId))
    .leftJoin(wi, eq(wi.inEntryId, automaticEntries.id))
    .leftJoin(wo, eq(wo.outEntryId, automaticEntries.id))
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
      .leftJoin(wi, eq(wi.inEntryId, automaticEntries.id))
      .leftJoin(wo, eq(wo.outEntryId, automaticEntries.id))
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
  toRow: ({ is_linked, plate_edited, images, changelogs, weighment, ...row }) => ({
    ...row,
    is_linked: is_linked === 1,
    plate_edited: plate_edited === 1,
    images: JSON.parse(images) as string[],
    changelogs: JSON.parse(changelogs) as AutomaticEntry["changelogs"],
    weighment: weighment === null ? null : (JSON.parse(weighment) as AutomaticEntry["weighment"]),
  }),
};
