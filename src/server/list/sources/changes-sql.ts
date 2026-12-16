// Shared SQL JSON subqueries for entries, weighments, and changes list sources.
// Closed-union `mode` chooses fixed SQLite table identifiers (no dynamic table names).
import { type SQL, type SQLWrapper, sql } from "void/db";

import type { OperationalMode } from "@/lib/rbac";

const changeSelectCols = sql`json_object('id', l.id, 'entry_id', l.entry_id,
  'weighment_id', l.weighment_id, 'new_weighment_id', l.new_weighment_id,
  'action', l.action, 'entry_type', l.entry_type, 'old_vehicle_number', l.old_vehicle_number,
  'new_vehicle_number', l.new_vehicle_number, 'reason', l.reason, 'actor_id', l.actor_id,
  'actor_name', u.name, 'actor_username', u.username, 'actor_role', u.role,
  'created_at', l.created_at) AS obj`;

/** JSON array of every change logged directly on any entry id in `entryIds`, newest first. */
export function entryChangesJson(mode: OperationalMode, entryIds: SQL): SQL {
  const from =
    mode === "automatic"
      ? sql`FROM automatic_changes l JOIN "user" u ON u.id = l.actor_id`
      : sql`FROM manual_changes l JOIN "user" u ON u.id = l.actor_id`;
  return sql`(SELECT json_group_array(json(obj)) FROM (
    SELECT ${changeSelectCols} ${from}
    WHERE l.entry_id IN (${entryIds})
    ORDER BY l.created_at DESC, l.id DESC))`;
}

/**
 * JSON array of changes belonging to one weighment: changes naming it as `weighment_id` or
 * `new_weighment_id`, plus changes on its entries while they were still unpaired (before creation).
 */
export function weighmentChangesJson(
  mode: OperationalMode,
  weighmentId: SQLWrapper,
  inEntryId: SQLWrapper,
  outEntryId: SQLWrapper,
  createdAt: SQLWrapper,
): SQL<string> {
  const from =
    mode === "automatic"
      ? sql`FROM automatic_changes l JOIN "user" u ON u.id = l.actor_id`
      : sql`FROM manual_changes l JOIN "user" u ON u.id = l.actor_id`;
  return sql<string>`(SELECT json_group_array(json(obj)) FROM (
    SELECT ${changeSelectCols} ${from}
    WHERE l.weighment_id = ${weighmentId}
       OR l.new_weighment_id = ${weighmentId}
       OR (l.entry_id IN (${inEntryId}, ${outEntryId})
           AND l.weighment_id IS NULL
           AND l.new_weighment_id IS NULL
           AND l.created_at <= ${createdAt})
    ORDER BY l.created_at DESC, l.id DESC))`;
}

/**
 * Vehicle plate for an automatic weighment: when split, returns the pre-split plate captured on
 * the plate_correction that split it (falling back to the in-entry plate if none was recorded).
 */
export function splitWeighmentPlateExpr(
  weighmentId: SQLWrapper,
  weighmentType: SQLWrapper,
  fallbackPlate: SQLWrapper,
): SQL<string> {
  return sql<string>`CASE WHEN ${weighmentType} = 'split' THEN COALESCE((
    SELECT l.old_vehicle_number FROM automatic_changes l
    WHERE l.weighment_id = ${weighmentId}
      AND l.action = 'plate_correction'
      AND l.new_weighment_id IS NOT ${weighmentId}
    ORDER BY l.id DESC LIMIT 1
  ), ${fallbackPlate}) ELSE ${fallbackPlate} END`;
}

/** Full AutomaticWeighment or ManualWeighment JSON object for `targetWeighmentId`, or null. */
export function weighmentRowJson(
  mode: OperationalMode,
  targetWeighmentId: SQLWrapper,
): SQL<string | null> {
  if (mode === "automatic") {
    const vehicleNumber = splitWeighmentPlateExpr(sql`w.id`, sql`w.type`, sql`ie.vehicle_number`);
    const changes = weighmentChangesJson(
      "automatic",
      sql`w.id`,
      sql`w.in_entry_id`,
      sql`w.out_entry_id`,
      sql`w.created_at`,
    );
    return sql<string | null>`(SELECT json_object(
        'id', w.id, 'factory_id', ic.factory_id, 'in_entry_id', w.in_entry_id,
        'out_entry_id', w.out_entry_id, 'vehicle_number', ${vehicleNumber}, 'gross', w.gross,
        'tare', w.tare, 'net', w.net, 'in_weight', ie.weight, 'out_weight', oe.weight, 'type', w.type,
        'in_time', ie.created_at, 'out_time', oe.created_at, 'in_center_id', ie.center_id,
        'in_center_name', ic.name, 'out_center_id', oe.center_id, 'out_center_name', oc.name,
        'in_images', json(ie.images), 'out_images', json(oe.images),
        'images', json((SELECT json_group_array(value) FROM (
          SELECT value FROM json_each(ie.images) UNION ALL SELECT value FROM json_each(oe.images)))),
        'changes', json(${changes}),
        'created_at', w.created_at, 'updated_at', w.updated_at,
        'plate_edited', json(CASE WHEN w.type <> 'split' AND EXISTS (SELECT 1 FROM automatic_changes pw
          WHERE pw.action = 'plate_correction'
            AND (pw.entry_id IN (w.in_entry_id, w.out_entry_id) OR pw.weighment_id = w.id))
          THEN 'true' ELSE 'false' END))
      FROM automatic_weighments w
      JOIN automatic_entries ie ON ie.id = w.in_entry_id JOIN centers ic ON ic.id = ie.center_id
      JOIN automatic_entries oe ON oe.id = w.out_entry_id JOIN centers oc ON oc.id = oe.center_id
      WHERE w.id = ${targetWeighmentId})`;
  }

  const changes = weighmentChangesJson(
    "manual",
    sql`w.id`,
    sql`w.in_entry_id`,
    sql`w.out_entry_id`,
    sql`w.created_at`,
  );
  return sql<string | null>`(SELECT json_object(
      'id', w.id, 'factory_id', ic.factory_id, 'in_entry_id', w.in_entry_id,
      'out_entry_id', w.out_entry_id, 'vehicle_number', ie.vehicle_number, 'gross', w.gross,
      'tare', w.tare, 'net', w.net, 'in_weight', ie.weight, 'out_weight', oe.weight, 'type', w.type,
      'in_time', ie.created_at, 'out_time', oe.created_at, 'in_center_id', ie.center_id,
      'in_center_name', ic.name, 'out_center_id', oe.center_id, 'out_center_name', oc.name,
      'in_images', json(ie.images), 'out_images', json(oe.images),
      'images', json((SELECT json_group_array(value) FROM (
        SELECT value FROM json_each(ie.images) UNION ALL SELECT value FROM json_each(oe.images)))),
      'changes', json(${changes}),
      'in_creator_id', ie.creator_id, 'in_creator_name', iu.name,
      'in_creator_username', iu.username, 'in_creator_role', iu.role,
      'out_creator_id', oe.creator_id, 'out_creator_name', ou.name,
      'out_creator_username', ou.username, 'out_creator_role', ou.role,
      'created_at', w.created_at, 'updated_at', w.updated_at)
    FROM manual_weighments w
    JOIN manual_entries ie ON ie.id = w.in_entry_id JOIN centers ic ON ic.id = ie.center_id
    JOIN manual_entries oe ON oe.id = w.out_entry_id JOIN centers oc ON oc.id = oe.center_id
    JOIN "user" iu ON iu.id = ie.creator_id JOIN "user" ou ON ou.id = oe.creator_id
    WHERE w.id = ${targetWeighmentId})`;
}
