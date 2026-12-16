// The automatic changelog list, replacing automatic_changelogs_view
// (MIG/schema/05_views.sql:278-305) and executeChangelogsQuery (MIG/lib/api/query/changelogs.ts).
// Each row carries the changed entry as the entries list returns it, so the table needs no second
// request. A factory reaches its changelogs through the entry's center. Subqueries are fixed SQL
// text; no value is interpolated into them.
import { automaticChangelogs, automaticEntries, centers } from "@schema";
import { userTable } from "@auth-schema";
import { count, eq, type SQL, sql } from "void/db";

import { type Changelog, CHANGELOG_ACTIONS, CHANGELOG_ENTRY_TYPES } from "@/schemas/changelog";

import { type ListDb, type ListSource, SEARCH_TERM } from "../engine.ts";

/** JSON array of the changelogs of the entry ids in `ids`, newest first, with the actor. */
const changelogsOf = (ids: SQL) => sql`(SELECT json_group_array(json(obj)) FROM (
  SELECT json_object('id', l.id, 'entry_id', l.entry_id, 'weighment_id', l.weighment_id,
    'action', l.action, 'entry_type', l.entry_type, 'old_vehicle_number', l.old_vehicle_number,
    'new_vehicle_number', l.new_vehicle_number, 'reason', l.reason, 'actor_id', l.actor_id,
    'actor_name', u.name, 'actor_username', u.username, 'actor_role', u.role,
    'created_at', l.created_at) AS obj
  FROM automatic_changelogs l JOIN "user" u ON u.id = l.actor_id
  WHERE l.entry_id IN (${ids})
  ORDER BY l.created_at DESC, l.id DESC))`;

/** The weighment the changed entry is paired into, from either side. */
const weighmentId = sql`COALESCE(ewi.id, ewo.id)`;

/** The paired weighment as automaticWeighmentSchema reads it. */
const weighmentJson = sql`(SELECT json_object(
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

/** The changed entry, as automaticEntrySchema reads it (the entries list's row, built in SQL). */
const entryJson = sql<string>`(SELECT json_object(
    'id', e.id, 'factory_id', ec.factory_id, 'center_id', e.center_id, 'center_name', ec.name,
    'vehicle_number', e.vehicle_number, 'weight', e.weight, 'type', e.type,
    'weighment_id', ${weighmentId}, 'weighment_type', COALESCE(ewi.type, ewo.type),
    'linked_entry_id', COALESCE(lo.id, li.id),
    'linked_entry_vehicle_number', COALESCE(lo.vehicle_number, li.vehicle_number),
    'linked_entry_weight', COALESCE(lo.weight, li.weight),
    'linked_entry_center_id', COALESCE(lco.id, lci.id),
    'linked_entry_center_name', COALESCE(lco.name, lci.name),
    'is_linked', json(CASE WHEN ${weighmentId} IS NOT NULL THEN 'true' ELSE 'false' END),
    'plate_edited', json(CASE WHEN EXISTS (SELECT 1 FROM automatic_changelogs pe
      WHERE pe.action = 'plate_correction'
        AND (pe.entry_id = e.id OR pe.weighment_id = ${weighmentId}))
      THEN 'true' ELSE 'false' END),
    'images', json(e.images),
    'changelogs', json(${changelogsOf(sql`e.id`)}),
    'weighment', json(${weighmentJson}),
    'created_at', e.created_at, 'updated_at', e.updated_at)
  FROM automatic_entries e JOIN centers ec ON ec.id = e.center_id
  LEFT JOIN automatic_weighments ewi ON ewi.in_entry_id = e.id
  LEFT JOIN automatic_weighments ewo ON ewo.out_entry_id = e.id
  LEFT JOIN automatic_entries lo ON lo.id = ewi.out_entry_id
  LEFT JOIN automatic_entries li ON li.id = ewo.in_entry_id
  LEFT JOIN centers lco ON lco.id = lo.center_id
  LEFT JOIN centers lci ON lci.id = li.center_id
  WHERE e.id = ${automaticChangelogs.entryId})`;

const projection = {
  id: automaticChangelogs.id,
  factory_id: centers.factoryId,
  entry_id: automaticChangelogs.entryId,
  weighment_id: automaticChangelogs.weighmentId,
  action: automaticChangelogs.action,
  // A void entry cannot be changed again, so a log never holds 'void' (changelogSchema).
  entry_type: sql<"in" | "out">`${automaticChangelogs.entryType}`,
  old_vehicle_number: automaticChangelogs.oldVehicleNumber,
  new_vehicle_number: automaticChangelogs.newVehicleNumber,
  reason: automaticChangelogs.reason,
  center_id: automaticEntries.centerId,
  center_name: centers.name,
  actor_id: automaticChangelogs.actorId,
  actor_name: userTable.name,
  // Staff accounts always have a username; the column is nullable only for the auth library.
  actor_username: sql<string>`${userTable.username}`,
  actor_role: userTable.role,
  created_at: automaticChangelogs.createdAt,
  vehicle_number: automaticEntries.vehicleNumber,
  entry: entryJson,
};

const rowsQuery = (db: ListDb) =>
  db
    .select(projection)
    .from(automaticChangelogs)
    .innerJoin(automaticEntries, eq(automaticEntries.id, automaticChangelogs.entryId))
    .innerJoin(centers, eq(centers.id, automaticEntries.centerId))
    .innerJoin(userTable, eq(userTable.id, automaticChangelogs.actorId))
    .$dynamic();

type RawChangelog = Awaited<ReturnType<ReturnType<typeof rowsQuery>["all"]>>[number];

export const automaticChangelogsSource: ListSource<RawChangelog, Changelog> = {
  rows: rowsQuery,
  // The same joins: the actor's role is searchable, and a missing actor would drop the row.
  count: (db) =>
    db
      .select({ n: count() })
      .from(automaticChangelogs)
      .innerJoin(automaticEntries, eq(automaticEntries.id, automaticChangelogs.entryId))
      .innerJoin(centers, eq(centers.id, automaticEntries.centerId))
      .innerJoin(userTable, eq(userTable.id, automaticChangelogs.actorId))
      .$dynamic(),
  scope: (factoryId) => eq(centers.factoryId, factoryId),
  sortColumns: {
    id: automaticChangelogs.id,
    entry_id: automaticChangelogs.entryId,
    weighment_id: automaticChangelogs.weighmentId,
    action: automaticChangelogs.action,
    entry_type: automaticChangelogs.entryType,
    old_vehicle_number: automaticChangelogs.oldVehicleNumber,
    new_vehicle_number: automaticChangelogs.newVehicleNumber,
    reason: automaticChangelogs.reason,
    center_id: automaticEntries.centerId,
    center_name: centers.name,
    actor_id: automaticChangelogs.actorId,
    actor_name: userTable.name,
    actor_username: userTable.username,
    actor_role: userTable.role,
    created_at: automaticChangelogs.createdAt,
  },
  defaultSort: { col: "created_at", ascending: false },
  idColumn: automaticChangelogs.id,
  idFilters: {
    id: automaticChangelogs.id,
    entry_id: automaticChangelogs.entryId,
    weighment_id: automaticChangelogs.weighmentId,
    center_id: automaticEntries.centerId,
  },
  enumFilters: {
    action: { column: automaticChangelogs.action, values: CHANGELOG_ACTIONS },
    entry_type: { column: automaticChangelogs.entryType, values: CHANGELOG_ENTRY_TYPES },
  },
  // The actor's id is Better Auth's text id.
  textIdFilters: { actor_id: automaticChangelogs.actorId },
  dateColumn: automaticChangelogs.createdAt,
  search: {
    text: [
      automaticChangelogs.oldVehicleNumber,
      automaticChangelogs.newVehicleNumber,
      automaticEntries.vehicleNumber,
      automaticChangelogs.reason,
      automaticChangelogs.action,
      automaticChangelogs.entryType,
      userTable.role,
    ],
    integer: [automaticChangelogs.id, automaticChangelogs.entryId, automaticChangelogs.weighmentId],
    numeric: [],
    relations: [
      (factoryId) => sql`${automaticEntries.centerId} IN (SELECT sc.id FROM centers sc
        WHERE sc.factory_id = ${factoryId} AND instr(lower(sc.name), lower(${SEARCH_TERM})) > 0)`,
      // The actor's name or username, within the factory.
      (factoryId) => sql`${automaticChangelogs.actorId} IN (SELECT su.id FROM "user" su
        WHERE su."factoryId" = ${factoryId} AND (instr(lower(su.name), lower(${SEARCH_TERM})) > 0
          OR instr(lower(su.username), lower(${SEARCH_TERM})) > 0))`,
    ],
  },
  toRow: ({ entry, ...row }) => ({ ...row, entry: JSON.parse(entry) as Changelog["entry"] }),
};
