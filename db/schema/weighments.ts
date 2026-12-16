import { userTable } from "@auth-schema";
import { type SQLWrapper, sql } from "void/db";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "void/schema-d1";
import {
  CHANGE_ACTIONS,
  ENTRY_TYPES,
  MANUAL_CHANGE_ACTIONS,
  MANUAL_WEIGHMENT_TYPES,
  NO_PLATE,
  WEIGHMENT_TYPES,
  createdAt,
  inList,
  isPlate,
  isPositiveInt,
  updatedAt,
} from "./columns.ts";
import { centers } from "./core.ts";

// Pairing, voiding and plate corrections run in app code as one db.batch each; the old
// triggers and RPCs are gone. Weights are whole kilograms. Whether a record's plate was
// already corrected is read from its changes (action = 'plate_correction').
//
// Indexes follow the tenant-scoped query shapes (a factory reaches its rows through its centers):
// - entry lists: `center_id IN (<factory's centers>) ORDER BY created_at DESC` → (center_id, created_at)
// - pairing: latest entry for a plate, `vehicle_number = ? AND center_id IN (…) ORDER BY id DESC`
//   → (vehicle_number); SQLite appends the rowid (id) to every index, so it is already id-ordered
// - weighment lists: join from the in-entry via in_entry_id (unique for type <> 'split'), or a created_at range
// - changes: read by entry or weighment
// No global created_at index on entries or changes: nothing lists them across factories.

const images = () =>
  text("images", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default(sql`'[]'`);
const imagesCheck = (name: string, column: SQLWrapper) =>
  check(name, sql`json_valid(${column}) AND json_type(${column}) = 'array'`);

/** Raw automated scale readings at centers. */
export const automaticEntries = sqliteTable(
  "automatic_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    centerId: integer("center_id")
      .notNull()
      .references(() => centers.id),
    vehicleNumber: text("vehicle_number").notNull().default(NO_PLATE),
    weight: integer("weight").notNull(),
    type: text("type", { enum: ENTRY_TYPES }).notNull().default("in"),
    images: images(),
    // Lowercase UUIDv7 from the device; its first 48 bits are created_at in epoch ms.
    idempotencyKey: text("idempotency_key").notNull().unique(),
    createdAt: text("created_at").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("automatic_entries_center_id_created_at_idx").on(t.centerId, t.createdAt),
    index("automatic_entries_vehicle_number_idx").on(t.vehicleNumber),
    check(
      "automatic_entries_vehicle_number_check",
      sql`${t.vehicleNumber} = ${sql.raw(`'${NO_PLATE}'`)} OR ${isPlate(t.vehicleNumber)}`,
    ),
    check("automatic_entries_weight_check", isPositiveInt(t.weight)),
    check("automatic_entries_type_check", inList(t.type, ENTRY_TYPES)),
    imagesCheck("automatic_entries_images_check", t.images),
    check(
      "automatic_entries_idempotency_key_check",
      sql`length(${t.idempotencyKey}) = 36 AND ${t.idempotencyKey} = lower(${t.idempotencyKey}) AND substr(${t.idempotencyKey}, 15, 1) = '7'`,
    ),
  ],
);

/** Raw operator-entered scale readings at centers. */
export const manualEntries = sqliteTable(
  "manual_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    centerId: integer("center_id")
      .notNull()
      .references(() => centers.id),
    creatorId: text("creator_id")
      .notNull()
      .references(() => userTable.id),
    vehicleNumber: text("vehicle_number").notNull(),
    weight: integer("weight").notNull(),
    type: text("type", { enum: ENTRY_TYPES }).notNull().default("in"),
    images: images(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("manual_entries_center_id_created_at_idx").on(t.centerId, t.createdAt),
    index("manual_entries_creator_id_idx").on(t.creatorId),
    index("manual_entries_vehicle_number_idx").on(t.vehicleNumber),
    check("manual_entries_vehicle_number_check", isPlate(t.vehicleNumber)),
    check("manual_entries_weight_check", isPositiveInt(t.weight)),
    check("manual_entries_type_check", inList(t.type, ENTRY_TYPES)),
    imagesCheck("manual_entries_images_check", t.images),
  ],
);

/** Pairs an automatic in-entry with its out-entry. gross/tare/type are computed by the writer. */
export const automaticWeighments = sqliteTable(
  "automatic_weighments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    inEntryId: integer("in_entry_id")
      .notNull()
      .references(() => automaticEntries.id),
    outEntryId: integer("out_entry_id")
      .notNull()
      .references(() => automaticEntries.id),
    gross: integer("gross").notNull(),
    tare: integer("tare").notNull(),
    net: integer("net").generatedAlwaysAs(sql`gross - tare`, { mode: "stored" }),
    type: text("type", { enum: WEIGHMENT_TYPES }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("automatic_weighments_in_entry_id_unique")
      .on(t.inEntryId)
      .where(sql`${t.type} <> 'split'`),
    uniqueIndex("automatic_weighments_out_entry_id_unique")
      .on(t.outEntryId)
      .where(sql`${t.type} <> 'split'`),
    index("automatic_weighments_created_at_idx").on(t.createdAt),
    check("automatic_weighments_distinct_entries_check", sql`${t.inEntryId} <> ${t.outEntryId}`),
    check("automatic_weighments_gross_check", isPositiveInt(t.gross)),
    check("automatic_weighments_tare_check", isPositiveInt(t.tare)),
    check("automatic_weighments_gross_tare_check", sql`${t.gross} >= ${t.tare}`),
    check("automatic_weighments_type_check", inList(t.type, WEIGHMENT_TYPES)),
  ],
);

/** Pairs a manual in-entry with its out-entry. gross/tare/type are computed by the writer. */
export const manualWeighments = sqliteTable(
  "manual_weighments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    inEntryId: integer("in_entry_id")
      .notNull()
      .unique()
      .references(() => manualEntries.id),
    outEntryId: integer("out_entry_id")
      .notNull()
      .unique()
      .references(() => manualEntries.id),
    gross: integer("gross").notNull(),
    tare: integer("tare").notNull(),
    net: integer("net").generatedAlwaysAs(sql`gross - tare`, { mode: "stored" }),
    type: text("type", { enum: MANUAL_WEIGHMENT_TYPES }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("manual_weighments_created_at_idx").on(t.createdAt),
    check("manual_weighments_distinct_entries_check", sql`${t.inEntryId} <> ${t.outEntryId}`),
    check("manual_weighments_gross_check", isPositiveInt(t.gross)),
    check("manual_weighments_tare_check", isPositiveInt(t.tare)),
    check("manual_weighments_gross_tare_check", sql`${t.gross} >= ${t.tare}`),
    check("manual_weighments_type_check", inList(t.type, MANUAL_WEIGHMENT_TYPES)),
  ],
);

// One change row per entry affected by a void, plate correction, or split. weighment_id is the
// weighment before the change (or voided), new_weighment_id is the weighment after.
const changeChecks = (
  prefix: string,
  t: {
    action: SQLWrapper;
    entryType: SQLWrapper;
    reason: SQLWrapper;
    oldVehicleNumber: SQLWrapper;
    newVehicleNumber: SQLWrapper;
  },
  actions: readonly string[],
) => [
  check(`${prefix}_action_check`, inList(t.action, actions)),
  check(`${prefix}_entry_type_check`, inList(t.entryType, ENTRY_TYPES)),
  check(`${prefix}_reason_check`, sql`length(trim(${t.reason})) BETWEEN 5 AND 500`),
  check(
    `${prefix}_plates_check`,
    sql`(${t.action} = 'plate_correction') = (${t.oldVehicleNumber} IS NOT NULL AND ${t.newVehicleNumber} IS NOT NULL) AND (${t.oldVehicleNumber} IS NULL) = (${t.newVehicleNumber} IS NULL)`,
  ),
];

export const automaticChanges = sqliteTable(
  "automatic_changes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    entryId: integer("entry_id")
      .notNull()
      .references(() => automaticEntries.id),
    weighmentId: integer("weighment_id").references(() => automaticWeighments.id),
    newWeighmentId: integer("new_weighment_id").references(() => automaticWeighments.id),
    action: text("action", { enum: CHANGE_ACTIONS }).notNull(),
    entryType: text("entry_type", { enum: ENTRY_TYPES }).notNull(),
    oldVehicleNumber: text("old_vehicle_number"),
    newVehicleNumber: text("new_vehicle_number"),
    reason: text("reason").notNull(),
    actorId: text("actor_id")
      .notNull()
      .references(() => userTable.id),
    createdAt: createdAt(),
  },
  (t) => [
    index("automatic_changes_entry_id_idx").on(t.entryId),
    index("automatic_changes_actor_id_idx").on(t.actorId),
    index("automatic_changes_weighment_id_idx")
      .on(t.weighmentId)
      .where(sql`${t.weighmentId} IS NOT NULL`),
    index("automatic_changes_new_weighment_id_idx")
      .on(t.newWeighmentId)
      .where(sql`${t.newWeighmentId} IS NOT NULL`),
    ...changeChecks("automatic_changes", t, CHANGE_ACTIONS),
    check(
      "automatic_changes_split_check",
      sql`${t.action} <> 'split' OR ${t.weighmentId} IS NOT NULL`,
    ),
  ],
);

export const manualChanges = sqliteTable(
  "manual_changes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    entryId: integer("entry_id")
      .notNull()
      .references(() => manualEntries.id),
    weighmentId: integer("weighment_id").references(() => manualWeighments.id),
    newWeighmentId: integer("new_weighment_id").references(() => manualWeighments.id),
    action: text("action", { enum: MANUAL_CHANGE_ACTIONS }).notNull(),
    entryType: text("entry_type", { enum: ENTRY_TYPES }).notNull(),
    oldVehicleNumber: text("old_vehicle_number"),
    newVehicleNumber: text("new_vehicle_number"),
    reason: text("reason").notNull(),
    actorId: text("actor_id")
      .notNull()
      .references(() => userTable.id),
    createdAt: createdAt(),
  },
  (t) => [
    index("manual_changes_entry_id_idx").on(t.entryId),
    index("manual_changes_actor_id_idx").on(t.actorId),
    index("manual_changes_weighment_id_idx")
      .on(t.weighmentId)
      .where(sql`${t.weighmentId} IS NOT NULL`),
    index("manual_changes_new_weighment_id_idx")
      .on(t.newWeighmentId)
      .where(sql`${t.newWeighmentId} IS NOT NULL`),
    ...changeChecks("manual_changes", t, MANUAL_CHANGE_ACTIONS),
  ],
);
