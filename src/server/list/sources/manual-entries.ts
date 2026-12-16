// The manual entries list, replacing manual_entries_view (MIG/schema/05_views.sql:207-270) and
// executeManualEntriesQuery (MIG/lib/api/query/entries.ts:58-83). Same shape as the automatic
// list plus the creator; no plate_edited (manual plates are never corrected). Subqueries are
// fixed SQL text; no value is interpolated into them.
import { userTable } from "@auth-schema";
import { centers, manualEntries, manualWeighments } from "@schema";
import { count, eq, type SQL, sql } from "void/db";
import { alias } from "void/schema-d1";

import { ENTRY_TYPES, type ManualEntry } from "@/schemas/entries";

import { type ListDb, type ListSource, SEARCH_TERM } from "../engine.ts";

const wi = alias(manualWeighments, "wi");
const wo = alias(manualWeighments, "wo");
const lo = alias(manualEntries, "lo");
const li = alias(manualEntries, "li");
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
  FROM manual_changelogs l JOIN "user" u ON u.id = l.actor_id
  WHERE l.entry_id IN (${entryIds})
  ORDER BY l.created_at DESC, l.id DESC))`;

/** JSON object of the paired weighment, as manualWeighmentSchema reads it; null if unpaired. */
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
    'in_creator_id', iu.id, 'in_creator_name', iu.name, 'in_creator_username', iu.username,
    'in_creator_role', iu.role, 'out_creator_id', ou.id, 'out_creator_name', ou.name,
    'out_creator_username', ou.username, 'out_creator_role', ou.role)
  FROM manual_weighments w
  JOIN manual_entries ie ON ie.id = w.in_entry_id JOIN centers ic ON ic.id = ie.center_id
  JOIN manual_entries oe ON oe.id = w.out_entry_id JOIN centers oc ON oc.id = oe.center_id
  JOIN "user" iu ON iu.id = ie.creator_id JOIN "user" ou ON ou.id = oe.creator_id
  WHERE w.id = ${weighmentId})`;

const projection = {
  id: manualEntries.id,
  factory_id: centers.factoryId,
  center_id: manualEntries.centerId,
  center_name: centers.name,
  creator_id: manualEntries.creatorId,
  creator_name: userTable.name,
  // Staff accounts always have a username (they sign in with it).
  creator_username: sql<string>`${userTable.username}`,
  creator_role: userTable.role,
  vehicle_number: manualEntries.vehicleNumber,
  weight: manualEntries.weight,
  type: manualEntries.type,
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
  images: sql<string>`${manualEntries.images}`,
  changelogs: sql<string>`${changelogsOf(sql`${manualEntries.id}`)}`,
  weighment: weighmentJson,
  created_at: manualEntries.createdAt,
  updated_at: manualEntries.updatedAt,
};

const rowsQuery = (db: ListDb) =>
  db
    .select(projection)
    .from(manualEntries)
    .innerJoin(centers, eq(centers.id, manualEntries.centerId))
    .innerJoin(userTable, eq(userTable.id, manualEntries.creatorId))
    .leftJoin(wi, eq(wi.inEntryId, manualEntries.id))
    .leftJoin(wo, eq(wo.outEntryId, manualEntries.id))
    .leftJoin(lo, eq(lo.id, wi.outEntryId))
    .leftJoin(li, eq(li.id, wo.inEntryId))
    .leftJoin(lco, eq(lco.id, lo.centerId))
    .leftJoin(lci, eq(lci.id, li.centerId))
    .$dynamic();

type RawManualEntry = Awaited<ReturnType<ReturnType<typeof rowsQuery>["all"]>>[number];

export const manualEntriesSource: ListSource<RawManualEntry, ManualEntry> = {
  rows: rowsQuery,
  // Only the joins a filter or search can read; the rest never change the row count.
  count: (db) =>
    db
      .select({ n: count() })
      .from(manualEntries)
      .innerJoin(centers, eq(centers.id, manualEntries.centerId))
      .innerJoin(userTable, eq(userTable.id, manualEntries.creatorId))
      .leftJoin(wi, eq(wi.inEntryId, manualEntries.id))
      .leftJoin(wo, eq(wo.outEntryId, manualEntries.id))
      .$dynamic(),
  scope: (factoryId) => eq(centers.factoryId, factoryId),
  sortColumns: {
    id: manualEntries.id,
    vehicle_number: manualEntries.vehicleNumber,
    weight: manualEntries.weight,
    type: manualEntries.type,
    weighment_id: weighmentId,
    center_id: manualEntries.centerId,
    center_name: centers.name,
    created_at: manualEntries.createdAt,
    updated_at: manualEntries.updatedAt,
    creator_id: manualEntries.creatorId,
    creator_name: userTable.name,
    creator_username: userTable.username,
    creator_role: userTable.role,
  },
  defaultSort: { col: "created_at", ascending: false },
  idColumn: manualEntries.id,
  idFilters: { id: manualEntries.id, center_id: manualEntries.centerId },
  enumFilters: { type: { column: manualEntries.type, values: ENTRY_TYPES } },
  textIdFilters: { creator_id: manualEntries.creatorId },
  dateColumn: manualEntries.createdAt,
  search: {
    text: [manualEntries.vehicleNumber, manualEntries.type, userTable.role],
    integer: [manualEntries.id, weighmentId],
    numeric: [manualEntries.weight],
    relations: [
      (factoryId) => sql`${manualEntries.centerId} IN (SELECT sc.id FROM centers sc
        WHERE sc.factory_id = ${factoryId} AND instr(lower(sc.name), lower(${SEARCH_TERM})) > 0)`,
      (factoryId) => sql`${manualEntries.creatorId} IN (SELECT su.id FROM "user" su
        WHERE su.factoryId = ${factoryId} AND (instr(lower(su.name), lower(${SEARCH_TERM})) > 0
          OR instr(lower(su.username), lower(${SEARCH_TERM})) > 0))`,
    ],
  },
  toRow: ({ is_linked, images, changelogs, weighment, ...row }) => ({
    ...row,
    is_linked: is_linked === 1,
    images: JSON.parse(images) as string[],
    changelogs: JSON.parse(changelogs) as ManualEntry["changelogs"],
    weighment: weighment === null ? null : (JSON.parse(weighment) as ManualEntry["weighment"]),
  }),
};
