// The manual entries list, replacing manual_entries_view (MIG/schema/05_views.sql:207-270) and
// executeManualEntriesQuery (MIG/lib/api/query/entries.ts:58-83). Same shape as the automatic
// list plus the creator; no plate_edited (manual plates are never corrected). Subqueries are
// fixed SQL text; no value is interpolated into them.
import { userTable } from "@auth-schema";
import { centers, manualEntries, manualWeighments } from "@schema";
import { count, eq, sql } from "void/db";
import { alias } from "void/schema-d1";

import { ENTRY_TYPES, type ManualEntry } from "@/schemas/entries";
import type { WeighmentType } from "@/schemas/weighments";

import { type ListDb, type ListSource, SEARCH_TERM } from "../engine.ts";
import { entryChangesJson, weighmentRowJson } from "./changes-sql.ts";

const wi = alias(manualWeighments, "wi");
const wo = alias(manualWeighments, "wo");
const lo = alias(manualEntries, "lo");
const li = alias(manualEntries, "li");
const lco = alias(centers, "lco");
const lci = alias(centers, "lci");

/** The weighment this entry is paired into, from either side. */
const weighmentId = sql<number | null>`COALESCE(${wi.id}, ${wo.id})`;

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
  weighment_type: sql<WeighmentType | null>`COALESCE(${wi.type}, ${wo.type})`,
  linked_entry_id: sql<number | null>`COALESCE(${lo.id}, ${li.id})`,
  linked_entry_vehicle_number: sql<
    string | null
  >`COALESCE(${lo.vehicleNumber}, ${li.vehicleNumber})`,
  linked_entry_weight: sql<number | null>`COALESCE(${lo.weight}, ${li.weight})`,
  linked_entry_center_id: sql<number | null>`COALESCE(${lco.id}, ${lci.id})`,
  linked_entry_center_name: sql<string | null>`COALESCE(${lco.name}, ${lci.name})`,
  is_linked: sql<number>`${weighmentId} IS NOT NULL`,
  images: sql<string>`${manualEntries.images}`,
  changes: sql<string>`${entryChangesJson("manual", sql`${manualEntries.id}`)}`,
  weighment: weighmentRowJson("manual", weighmentId),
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
  textFilters: { vehicle_number: manualEntries.vehicleNumber },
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
  toRow: ({ is_linked, images, changes, weighment, ...row }) => ({
    ...row,
    is_linked: is_linked === 1,
    images: JSON.parse(images) as string[],
    changes: JSON.parse(changes) as ManualEntry["changes"],
    weighment: weighment === null ? null : (JSON.parse(weighment) as ManualEntry["weighment"]),
  }),
};
