// The automatic weighments list, replacing automatic_weighments_view (MIG/schema/05_views.sql:12-67)
// and executeAutomaticWeighmentsQuery (MIG/lib/api/query/weighments.ts). A factory reaches its
// weighments through both entries' centers. Subqueries are fixed SQL text; no value is
// interpolated into them.
import { automaticEntries, automaticWeighments, centers } from "@schema";
import { count, eq, sql } from "void/db";
import { alias } from "void/schema-d1";

import { type AutomaticWeighment, WEIGHMENT_TYPES } from "@/schemas/weighments";

import { type ListDb, type ListSource, SEARCH_TERM } from "../engine.ts";
import { splitWeighmentPlateExpr, weighmentChangesJson } from "./changes-sql.ts";

const w = automaticWeighments;
const ie = alias(automaticEntries, "ie");
const oe = alias(automaticEntries, "oe");
const ic = alias(centers, "ic");
const oc = alias(centers, "oc");
const vehicleNumber = splitWeighmentPlateExpr(w.id, w.type, ie.vehicleNumber);

const projection = {
  id: w.id,
  factory_id: ic.factoryId,
  in_entry_id: w.inEntryId,
  out_entry_id: w.outEntryId,
  vehicle_number: vehicleNumber,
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
  // Both entries' scoped changes (or changes directly touching/forming this weighment), newest first.
  changes: weighmentChangesJson("automatic", w.id, w.inEntryId, w.outEntryId, w.createdAt),
  created_at: w.createdAt,
  updated_at: w.updatedAt,
  // Amendment F6: a plate correction on either entry or on this weighment (split weighments have their own badge).
  plate_edited: sql<number>`${w.type} <> 'split' AND EXISTS (SELECT 1 FROM automatic_changes pe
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
    vehicle_number: vehicleNumber,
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
  textFilters: { vehicle_number: vehicleNumber },
  dateColumn: w.createdAt,
  search: {
    text: [vehicleNumber, w.type],
    integer: [w.id],
    numeric: [w.net, w.gross, w.tare],
    relations: [
      (factoryId) => sql`${ie.centerId} IN ${centerNamed(factoryId)}`,
      (factoryId) => sql`${oe.centerId} IN ${centerNamed(factoryId)}`,
    ],
  },
  toRow: ({ plate_edited, in_images, out_images, images, changes, ...row }) => ({
    ...row,
    plate_edited: plate_edited === 1,
    in_images: JSON.parse(in_images) as string[],
    out_images: JSON.parse(out_images) as string[],
    images: JSON.parse(images) as string[],
    changes: JSON.parse(changes) as AutomaticWeighment["changes"],
  }),
};
