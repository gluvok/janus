// The manual changelog list, replacing manual_changelogs_view
// (MIG/schema/05_views.sql:308-335) and executeChangelogsQuery (MIG/lib/api/query/changelogs.ts).
// Each row carries the changed entry as the entries list returns it, so the table needs no second
// request. A factory reaches its changelogs through the entry's center. Subqueries are fixed SQL
// text; no value is interpolated into them.
import { manualChangelogs, manualEntries, centers } from "@schema";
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
  FROM manual_changelogs l JOIN "user" u ON u.id = l.actor_id
  WHERE l.entry_id IN (${ids})
  ORDER BY l.created_at DESC, l.id DESC))`;

/** The weighment the changed entry is paired into, from either side. */
const weighmentId = sql`COALESCE(ewi.id, ewo.id)`;

/** The paired weighment as manualWeighmentSchema reads it. */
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
    'in_creator_id', ie.creator_id, 'in_creator_name', icu.name,
    'in_creator_username', icu.username, 'in_creator_role', icu.role,
    'out_creator_id', oe.creator_id, 'out_creator_name', ocu.name,
    'out_creator_username', ocu.username, 'out_creator_role', ocu.role,
    'created_at', w.created_at, 'updated_at', w.updated_at)
  FROM manual_weighments w
  JOIN manual_entries ie ON ie.id = w.in_entry_id JOIN centers ic ON ic.id = ie.center_id
  JOIN manual_entries oe ON oe.id = w.out_entry_id JOIN centers oc ON oc.id = oe.center_id
  JOIN "user" icu ON icu.id = ie.creator_id JOIN "user" ocu ON ocu.id = oe.creator_id
  WHERE w.id = ${weighmentId})`;

/** The changed entry, as manualEntrySchema reads it (the entries list's row, built in SQL). */
const entryJson = sql<string>`(SELECT json_object(
    'id', e.id, 'factory_id', ec.factory_id, 'center_id', e.center_id, 'center_name', ec.name,
    'creator_id', e.creator_id, 'creator_name', cu.name, 'creator_username', cu.username,
    'creator_role', cu.role,
    'vehicle_number', e.vehicle_number, 'weight', e.weight, 'type', e.type,
    'weighment_id', ${weighmentId}, 'weighment_type', COALESCE(ewi.type, ewo.type),
    'linked_entry_id', COALESCE(lo.id, li.id),
    'linked_entry_vehicle_number', COALESCE(lo.vehicle_number, li.vehicle_number),
    'linked_entry_weight', COALESCE(lo.weight, li.weight),
    'linked_entry_center_id', COALESCE(lco.id, lci.id),
    'linked_entry_center_name', COALESCE(lco.name, lci.name),
    'is_linked', json(CASE WHEN ${weighmentId} IS NOT NULL THEN 'true' ELSE 'false' END),
    'images', json(e.images),
    'changelogs', json(${changelogsOf(sql`e.id`)}),
    'weighment', json(${weighmentJson}),
    'created_at', e.created_at, 'updated_at', e.updated_at)
  FROM manual_entries e JOIN centers ec ON ec.id = e.center_id
  JOIN "user" cu ON cu.id = e.creator_id
  LEFT JOIN manual_weighments ewi ON ewi.in_entry_id = e.id
  LEFT JOIN manual_weighments ewo ON ewo.out_entry_id = e.id
  LEFT JOIN manual_entries lo ON lo.id = ewi.out_entry_id
  LEFT JOIN manual_entries li ON li.id = ewo.in_entry_id
  LEFT JOIN centers lco ON lco.id = lo.center_id
  LEFT JOIN centers lci ON lci.id = li.center_id
  WHERE e.id = ${manualChangelogs.entryId})`;

const projection = {
  id: manualChangelogs.id,
  factory_id: centers.factoryId,
  entry_id: manualChangelogs.entryId,
  weighment_id: manualChangelogs.weighmentId,
  action: manualChangelogs.action,
  // A void entry cannot be changed again, so a log never holds 'void' (changelogSchema).
  entry_type: sql<"in" | "out">`${manualChangelogs.entryType}`,
  old_vehicle_number: manualChangelogs.oldVehicleNumber,
  new_vehicle_number: manualChangelogs.newVehicleNumber,
  reason: manualChangelogs.reason,
  center_id: manualEntries.centerId,
  center_name: centers.name,
  actor_id: manualChangelogs.actorId,
  actor_name: userTable.name,
  // Staff accounts always have a username; the column is nullable only for the auth library.
  actor_username: sql<string>`${userTable.username}`,
  actor_role: userTable.role,
  created_at: manualChangelogs.createdAt,
  vehicle_number: manualEntries.vehicleNumber,
  entry: entryJson,
};

const rowsQuery = (db: ListDb) =>
  db
    .select(projection)
    .from(manualChangelogs)
    .innerJoin(manualEntries, eq(manualEntries.id, manualChangelogs.entryId))
    .innerJoin(centers, eq(centers.id, manualEntries.centerId))
    .innerJoin(userTable, eq(userTable.id, manualChangelogs.actorId))
    .$dynamic();

type RawChangelog = Awaited<ReturnType<ReturnType<typeof rowsQuery>["all"]>>[number];

export const manualChangelogsSource: ListSource<RawChangelog, Changelog> = {
  rows: rowsQuery,
  // The same joins: the actor's role is searchable, and a missing actor would drop the row.
  count: (db) =>
    db
      .select({ n: count() })
      .from(manualChangelogs)
      .innerJoin(manualEntries, eq(manualEntries.id, manualChangelogs.entryId))
      .innerJoin(centers, eq(centers.id, manualEntries.centerId))
      .innerJoin(userTable, eq(userTable.id, manualChangelogs.actorId))
      .$dynamic(),
  scope: (factoryId) => eq(centers.factoryId, factoryId),
  sortColumns: {
    id: manualChangelogs.id,
    entry_id: manualChangelogs.entryId,
    weighment_id: manualChangelogs.weighmentId,
    action: manualChangelogs.action,
    entry_type: manualChangelogs.entryType,
    old_vehicle_number: manualChangelogs.oldVehicleNumber,
    new_vehicle_number: manualChangelogs.newVehicleNumber,
    reason: manualChangelogs.reason,
    center_id: manualEntries.centerId,
    center_name: centers.name,
    actor_id: manualChangelogs.actorId,
    actor_name: userTable.name,
    actor_username: userTable.username,
    actor_role: userTable.role,
    created_at: manualChangelogs.createdAt,
  },
  defaultSort: { col: "created_at", ascending: false },
  idColumn: manualChangelogs.id,
  idFilters: {
    id: manualChangelogs.id,
    entry_id: manualChangelogs.entryId,
    weighment_id: manualChangelogs.weighmentId,
    center_id: manualEntries.centerId,
  },
  enumFilters: {
    action: { column: manualChangelogs.action, values: CHANGELOG_ACTIONS },
    entry_type: { column: manualChangelogs.entryType, values: CHANGELOG_ENTRY_TYPES },
  },
  // The actor's id is Better Auth's text id.
  textIdFilters: { actor_id: manualChangelogs.actorId },
  dateColumn: manualChangelogs.createdAt,
  search: {
    text: [
      manualChangelogs.oldVehicleNumber,
      manualChangelogs.newVehicleNumber,
      manualEntries.vehicleNumber,
      manualChangelogs.reason,
      manualChangelogs.action,
      manualChangelogs.entryType,
      userTable.role,
    ],
    integer: [manualChangelogs.id, manualChangelogs.entryId, manualChangelogs.weighmentId],
    numeric: [],
    relations: [
      (factoryId) => sql`${manualEntries.centerId} IN (SELECT sc.id FROM centers sc
        WHERE sc.factory_id = ${factoryId} AND instr(lower(sc.name), lower(${SEARCH_TERM})) > 0)`,
      // The actor's name or username, within the factory.
      (factoryId) => sql`${manualChangelogs.actorId} IN (SELECT su.id FROM "user" su
        WHERE su."factoryId" = ${factoryId} AND (instr(lower(su.name), lower(${SEARCH_TERM})) > 0
          OR instr(lower(su.username), lower(${SEARCH_TERM})) > 0))`,
    ],
  },
  toRow: ({ entry, ...row }) => ({ ...row, entry: JSON.parse(entry) as Changelog["entry"] }),
};
