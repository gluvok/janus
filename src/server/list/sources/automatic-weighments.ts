// The automatic weighments list, replacing automatic_weighments_view (MIG/schema/05_views.sql:12-67)
// and executeAutomaticWeighmentsQuery (MIG/lib/api/query/weighments.ts). A factory reaches its
// weighments through both entries' centers. Subqueries are fixed SQL text; no value is
// interpolated into them.
import { automaticEntries, automaticWeighments, centers } from "@schema";
import { count, eq, sql } from "void/db";
import { alias } from "void/schema-d1";

import { type AutomaticWeighment, WEIGHMENT_TYPES } from "@/schemas/weighments";

import { type ListDb, type ListSource, SEARCH_TERM } from "../engine.ts";

const w = automaticWeighments;
const ie = alias(automaticEntries, "ie");
const oe = alias(automaticEntries, "oe");
const ic = alias(centers, "ic");
const oc = alias(centers, "oc");

const projection = {
  id: w.id,
  factory_id: ic.factoryId,
  in_entry_id: w.inEntryId,
  out_entry_id: w.outEntryId,
  vehicle_number: ie.vehicleNumber,
  gross: w.gross,
  tare: w.tare,
  net: sql<number>`${w.net}`,
  in_weight: ie.weight,
  out_weight: oe.weight,
  type: w.type,
  in_time: ie.createdAt,
  out_time: oe.createdAt,
  in_center_id: ie.centerId,
  in_center_name: ic.name,
  out_center_id: oe.centerId,
  out_center_name: oc.name,
  in_images: sql<string>`${ie.images}`,
  out_images: sql<string>`${oe.images}`,
  images: sql<string>`(SELECT json_group_array(value) FROM (
    SELECT value FROM json_each(${ie.images}) UNION ALL SELECT value FROM json_each(${oe.images})))`,
  // Both entries' changelogs, newest first, with the actor.
  changelogs: sql<string>`(SELECT json_group_array(json(obj)) FROM (
    SELECT json_object('id', l.id, 'entry_id', l.entry_id, 'weighment_id', l.weighment_id,
      'action', l.action, 'entry_type', l.entry_type, 'old_vehicle_number', l.old_vehicle_number,
      'new_vehicle_number', l.new_vehicle_number, 'reason', l.reason, 'actor_id', l.actor_id,
      'actor_name', u.name, 'actor_username', u.username, 'actor_role', u.role,
      'created_at', l.created_at) AS obj
    FROM automatic_changelogs l JOIN "user" u ON u.id = l.actor_id
    WHERE l.entry_id IN (${w.inEntryId}, ${w.outEntryId})
    ORDER BY l.created_at DESC, l.id DESC))`,
  created_at: w.createdAt,
  updated_at: w.updatedAt,
  // Amendment F6: a plate correction on either entry or on this weighment.
  plate_edited: sql<number>`EXISTS (SELECT 1 FROM automatic_changelogs pe
    WHERE pe.action = 'plate_correction'
      AND (pe.entry_id IN (${w.inEntryId}, ${w.outEntryId}) OR pe.weighment_id = ${w.id}))`,
};

const rowsQuery = (db: ListDb) =>
  db
    .select(projection)
    .from(w)
    .innerJoin(ie, eq(ie.id, w.inEntryId))
    .innerJoin(ic, eq(ic.id, ie.centerId))
    .innerJoin(oe, eq(oe.id, w.outEntryId))
    .innerJoin(oc, eq(oc.id, oe.centerId))
    .$dynamic();

type RawAutomaticWeighment = Awaited<ReturnType<ReturnType<typeof rowsQuery>["all"]>>[number];

/** Centers of the factory whose name holds the search term. */
const centerNamed = (factoryId: number) => sql`(SELECT sc.id FROM centers sc
  WHERE sc.factory_id = ${factoryId} AND instr(lower(sc.name), lower(${SEARCH_TERM})) > 0)`;

export const automaticWeighmentsSource: ListSource<RawAutomaticWeighment, AutomaticWeighment> = {
  rows: rowsQuery,
  // Every join is read by the scope, the search or a filter.
  count: (db) =>
    db
      .select({ n: count() })
      .from(w)
      .innerJoin(ie, eq(ie.id, w.inEntryId))
      .innerJoin(ic, eq(ic.id, ie.centerId))
      .innerJoin(oe, eq(oe.id, w.outEntryId))
      .innerJoin(oc, eq(oc.id, oe.centerId))
      .$dynamic(),
  // Both entries, as the plate-correction writer requires (src/server/records/plate-correction.ts).
  scope: (factoryId) => sql`(${ic.factoryId} = ${factoryId} AND ${oc.factoryId} = ${factoryId})`,
  sortColumns: {
    id: w.id,
    vehicle_number: ie.vehicleNumber,
    gross: w.gross,
    tare: w.tare,
    net: w.net,
    type: w.type,
    in_entry_id: w.inEntryId,
    out_entry_id: w.outEntryId,
    in_center_id: ie.centerId,
    in_center_name: ic.name,
    out_center_id: oe.centerId,
    out_center_name: oc.name,
    in_time: ie.createdAt,
    out_time: oe.createdAt,
    created_at: w.createdAt,
    updated_at: w.updatedAt,
  },
  defaultSort: { col: "created_at", ascending: false },
  idColumn: w.id,
  idFilters: { id: w.id, in_center_id: ie.centerId, out_center_id: oe.centerId },
  enumFilters: { type: { column: w.type, values: WEIGHMENT_TYPES } },
  textIdFilters: {},
  dateColumn: w.createdAt,
  search: {
    text: [ie.vehicleNumber, w.type],
    integer: [w.id],
    numeric: [w.net, w.gross, w.tare],
    relations: [
      (factoryId) => sql`${ie.centerId} IN ${centerNamed(factoryId)}`,
      (factoryId) => sql`${oe.centerId} IN ${centerNamed(factoryId)}`,
    ],
  },
  toRow: ({ plate_edited, in_images, out_images, images, changelogs, ...row }) => ({
    ...row,
    plate_edited: plate_edited === 1,
    in_images: JSON.parse(in_images) as string[],
    out_images: JSON.parse(out_images) as string[],
    images: JSON.parse(images) as string[],
    changelogs: JSON.parse(changelogs) as AutomaticWeighment["changelogs"],
  }),
};
