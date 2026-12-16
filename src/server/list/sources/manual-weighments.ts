// The manual weighments list, replacing manual_weighments_view (MIG/schema/05_views.sql:70-133)
// and executeManualWeighmentsQuery (MIG/lib/api/query/weighments.ts:74-108). Rows are scoped
// through the in entry's center. Subqueries are fixed SQL text; no value is interpolated into them.
import { userTable } from "@auth-schema";
import { centers, manualEntries, manualWeighments } from "@schema";
import { count, eq, type SQLWrapper, sql } from "void/db";
import { alias } from "void/schema-d1";

import { type ManualWeighment, WEIGHMENT_TYPES } from "@/schemas/weighments";

import { type ListDb, type ListSource, SEARCH_TERM } from "../engine.ts";
import { weighmentChangesJson } from "./changes-sql.ts";

const w = manualWeighments;
const ie = alias(manualEntries, "ie");
const oe = alias(manualEntries, "oe");
const ic = alias(centers, "ic");
const oc = alias(centers, "oc");
const iu = alias(userTable, "iu");
const ou = alias(userTable, "ou");

/** JSON array of both entries' scoped changes, newest first, with the actor. */
const changes = weighmentChangesJson("manual", w.id, w.inEntryId, w.outEntryId, w.createdAt);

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
  changes,
  created_at: w.createdAt,
  updated_at: w.updatedAt,
  in_creator_id: ie.creatorId,
  in_creator_name: iu.name,
  // Staff accounts always have a username (they sign in with it).
  in_creator_username: sql<string>`${iu.username}`,
  in_creator_role: iu.role,
  out_creator_id: oe.creatorId,
  out_creator_name: ou.name,
  out_creator_username: sql<string>`${ou.username}`,
  out_creator_role: ou.role,
};

const rowsQuery = (db: ListDb) =>
  db
    .select(projection)
    .from(w)
    .innerJoin(ie, eq(ie.id, w.inEntryId))
    .innerJoin(ic, eq(ic.id, ie.centerId))
    .innerJoin(iu, eq(iu.id, ie.creatorId))
    .innerJoin(oe, eq(oe.id, w.outEntryId))
    .innerJoin(oc, eq(oc.id, oe.centerId))
    .innerJoin(ou, eq(ou.id, oe.creatorId))
    .$dynamic();

type RawManualWeighment = Awaited<ReturnType<ReturnType<typeof rowsQuery>["all"]>>[number];

/** Centers of the factory whose name contains the search term. */
const centerMatches = (column: SQLWrapper, factoryId: number) =>
  sql`${column} IN (SELECT sc.id FROM centers sc
    WHERE sc.factory_id = ${factoryId} AND instr(lower(sc.name), lower(${SEARCH_TERM})) > 0)`;

/** Users of the factory whose name or username contains the search term. */
const creatorMatches = (column: SQLWrapper, factoryId: number) =>
  sql`${column} IN (SELECT su.id FROM "user" su
    WHERE su.factoryId = ${factoryId} AND (instr(lower(su.name), lower(${SEARCH_TERM})) > 0
      OR instr(lower(su.username), lower(${SEARCH_TERM})) > 0))`;

export const manualWeighmentsSource: ListSource<RawManualWeighment, ManualWeighment> = {
  rows: rowsQuery,
  count: (db) =>
    db
      .select({ n: count() })
      .from(w)
      .innerJoin(ie, eq(ie.id, w.inEntryId))
      .innerJoin(ic, eq(ic.id, ie.centerId))
      .innerJoin(iu, eq(iu.id, ie.creatorId))
      .innerJoin(oe, eq(oe.id, w.outEntryId))
      .innerJoin(ou, eq(ou.id, oe.creatorId))
      .$dynamic(),
  scope: (factoryId) => eq(ic.factoryId, factoryId),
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
    in_creator_id: ie.creatorId,
    in_creator_name: iu.name,
    in_creator_username: iu.username,
    in_creator_role: iu.role,
    out_creator_id: oe.creatorId,
    out_creator_name: ou.name,
    out_creator_username: ou.username,
    out_creator_role: ou.role,
  },
  defaultSort: { col: "created_at", ascending: false },
  idColumn: w.id,
  idFilters: { id: w.id, in_center_id: ie.centerId, out_center_id: oe.centerId },
  enumFilters: { type: { column: w.type, values: WEIGHMENT_TYPES } },
  textIdFilters: { in_creator_id: ie.creatorId, out_creator_id: oe.creatorId },
  textFilters: { vehicle_number: ie.vehicleNumber },
  dateColumn: w.createdAt,
  search: {
    text: [ie.vehicleNumber, w.type, iu.role, ou.role],
    integer: [w.id],
    numeric: [w.net, w.gross, w.tare],
    relations: [
      (factoryId) => centerMatches(ie.centerId, factoryId),
      (factoryId) => centerMatches(oe.centerId, factoryId),
      (factoryId) => creatorMatches(ie.creatorId, factoryId),
      (factoryId) => creatorMatches(oe.creatorId, factoryId),
    ],
  },
  toRow: ({ in_images, out_images, images, changes: logs, ...row }) => ({
    ...row,
    in_images: JSON.parse(in_images) as string[],
    out_images: JSON.parse(out_images) as string[],
    images: JSON.parse(images) as string[],
    changes: JSON.parse(logs) as ManualWeighment["changes"],
  }),
};
