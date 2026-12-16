// The automatic changes list, replacing automatic_changes_view
// (MIG/schema/05_views.sql) and executeChangesQuery (MIG/lib/api/query/changes.ts).
// Each row carries the changed entry as the entries list returns it, plus the weighment before
// and after (or null), so the table needs no second request. A factory reaches its changes
// through the entry's center. Subqueries are fixed SQL text; no value is interpolated into them.
import { automaticChanges, automaticEntries, centers } from "@schema";
import { userTable } from "@auth-schema";
import { count, eq, sql } from "void/db";

import { CHANGE_ACTIONS, CHANGE_ENTRY_TYPES, type Changes } from "@/schemas/changes";

import { type ListDb, type ListSource, SEARCH_TERM } from "../engine.ts";
import { entryChangesJson, weighmentRowJson } from "./changes-sql.ts";

/** The active weighment the changed entry is currently paired into, from either side. */
const weighmentId = sql`COALESCE(ewi.id, ewo.id)`;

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
    'plate_edited', json(CASE WHEN EXISTS (SELECT 1 FROM automatic_changes pe
      WHERE pe.action = 'plate_correction'
        AND (pe.entry_id = e.id OR pe.weighment_id = ${weighmentId}))
      THEN 'true' ELSE 'false' END),
    'images', json(e.images),
    'changes', json(${entryChangesJson("automatic", sql`e.id`)}),
    'weighment', json(${weighmentRowJson("automatic", weighmentId)}),
    'created_at', e.created_at, 'updated_at', e.updated_at)
  FROM automatic_entries e JOIN centers ec ON ec.id = e.center_id
  LEFT JOIN automatic_weighments ewi ON ewi.in_entry_id = e.id AND ewi.type <> 'split'
  LEFT JOIN automatic_weighments ewo ON ewo.out_entry_id = e.id AND ewo.type <> 'split'
  LEFT JOIN automatic_entries lo ON lo.id = ewi.out_entry_id
  LEFT JOIN automatic_entries li ON li.id = ewo.in_entry_id
  LEFT JOIN centers lco ON lco.id = lo.center_id
  LEFT JOIN centers lci ON lci.id = li.center_id
  WHERE e.id = ${automaticChanges.entryId})`;

const projection = {
  id: automaticChanges.id,
  factory_id: centers.factoryId,
  entry_id: automaticChanges.entryId,
  weighment_id: automaticChanges.weighmentId,
  new_weighment_id: automaticChanges.newWeighmentId,
  action: automaticChanges.action,
  // A void entry cannot be changed again, so a change never holds 'void' (changeSchema).
  entry_type: sql<"in" | "out">`${automaticChanges.entryType}`,
  old_vehicle_number: automaticChanges.oldVehicleNumber,
  new_vehicle_number: automaticChanges.newVehicleNumber,
  reason: automaticChanges.reason,
  center_id: automaticEntries.centerId,
  center_name: centers.name,
  actor_id: automaticChanges.actorId,
  actor_name: userTable.name,
  // Staff accounts always have a username; the column is nullable only for the auth library.
  actor_username: sql<string>`${userTable.username}`,
  actor_role: userTable.role,
  created_at: automaticChanges.createdAt,
  vehicle_number: automaticEntries.vehicleNumber,
  entry: entryJson,
  weighment: weighmentRowJson("automatic", automaticChanges.weighmentId),
  new_weighment: weighmentRowJson("automatic", automaticChanges.newWeighmentId),
};

const rowsQuery = (db: ListDb) =>
  db
    .select(projection)
    .from(automaticChanges)
    .innerJoin(automaticEntries, eq(automaticEntries.id, automaticChanges.entryId))
    .innerJoin(centers, eq(centers.id, automaticEntries.centerId))
    .innerJoin(userTable, eq(userTable.id, automaticChanges.actorId))
    .$dynamic();

type RawChange = Awaited<ReturnType<ReturnType<typeof rowsQuery>["all"]>>[number];

export const automaticChangesSource: ListSource<RawChange, Changes> = {
  rows: rowsQuery,
  // The same joins: the actor's role is searchable, and a missing actor would drop the row.
  count: (db) =>
    db
      .select({ n: count() })
      .from(automaticChanges)
      .innerJoin(automaticEntries, eq(automaticEntries.id, automaticChanges.entryId))
      .innerJoin(centers, eq(centers.id, automaticEntries.centerId))
      .innerJoin(userTable, eq(userTable.id, automaticChanges.actorId))
      .$dynamic(),
  scope: (factoryId) => eq(centers.factoryId, factoryId),
  sortColumns: {
    id: automaticChanges.id,
    entry_id: automaticChanges.entryId,
    weighment_id: automaticChanges.weighmentId,
    new_weighment_id: automaticChanges.newWeighmentId,
    action: automaticChanges.action,
    entry_type: automaticChanges.entryType,
    old_vehicle_number: automaticChanges.oldVehicleNumber,
    new_vehicle_number: automaticChanges.newVehicleNumber,
    reason: automaticChanges.reason,
    center_id: automaticEntries.centerId,
    center_name: centers.name,
    actor_id: automaticChanges.actorId,
    actor_name: userTable.name,
    actor_username: userTable.username,
    actor_role: userTable.role,
    created_at: automaticChanges.createdAt,
  },
  defaultSort: { col: "created_at", ascending: false },
  idColumn: automaticChanges.id,
  idFilters: {
    id: automaticChanges.id,
    entry_id: automaticChanges.entryId,
    weighment_id: automaticChanges.weighmentId,
    new_weighment_id: automaticChanges.newWeighmentId,
    center_id: automaticEntries.centerId,
  },
  enumFilters: {
    action: { column: automaticChanges.action, values: CHANGE_ACTIONS },
    entry_type: { column: automaticChanges.entryType, values: CHANGE_ENTRY_TYPES },
  },
  // The actor's id is Better Auth's text id.
  textIdFilters: { actor_id: automaticChanges.actorId },
  dateColumn: automaticChanges.createdAt,
  search: {
    text: [
      automaticChanges.oldVehicleNumber,
      automaticChanges.newVehicleNumber,
      automaticEntries.vehicleNumber,
      automaticChanges.reason,
      automaticChanges.action,
      automaticChanges.entryType,
      userTable.role,
    ],
    integer: [
      automaticChanges.id,
      automaticChanges.entryId,
      automaticChanges.weighmentId,
      automaticChanges.newWeighmentId,
    ],
    numeric: [],
    relations: [
      (factoryId) => sql`${automaticEntries.centerId} IN (SELECT sc.id FROM centers sc
        WHERE sc.factory_id = ${factoryId} AND instr(lower(sc.name), lower(${SEARCH_TERM})) > 0)`,
      // The actor's name or username, within the factory.
      (factoryId) => sql`${automaticChanges.actorId} IN (SELECT su.id FROM "user" su
        WHERE su."factoryId" = ${factoryId} AND (instr(lower(su.name), lower(${SEARCH_TERM})) > 0
          OR instr(lower(su.username), lower(${SEARCH_TERM})) > 0))`,
    ],
  },
  toRow: ({ entry, weighment, new_weighment, ...row }) => ({
    ...row,
    entry: JSON.parse(entry) as Changes["entry"],
    weighment: weighment === null ? null : (JSON.parse(weighment) as Changes["weighment"]),
    new_weighment:
      new_weighment === null ? null : (JSON.parse(new_weighment) as Changes["new_weighment"]),
  }),
};
