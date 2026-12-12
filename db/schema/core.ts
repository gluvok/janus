import { userTable } from "@auth-schema";
import { sql } from "void/db";
import { check, index, integer, sqliteTable, text, unique } from "void/schema-d1";
import { createdAt, isSha256Hex, lengthBetween, updatedAt } from "./columns.ts";

export const factories = sqliteTable(
  "factories",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    receiptImagesPerRow: integer("receipt_images_per_row").notNull().default(2),
    apiKeyHash: text("api_key_hash").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("factories_name_check", lengthBetween(t.name, 3, 50)),
    check(
      "factories_receipt_images_per_row_check",
      sql`typeof(${t.receiptImagesPerRow}) = 'integer' AND ${t.receiptImagesPerRow} BETWEEN 1 AND 2`,
    ),
    check("factories_api_key_hash_check", isSha256Hex(t.apiKeyHash)),
  ],
);

export const centers = sqliteTable(
  "centers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    factoryId: integer("factory_id")
      .notNull()
      .references(() => factories.id),
    name: text("name").notNull(),
    apiKeyHash: text("api_key_hash").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Also serves as the factory_id index.
    unique("centers_factory_id_name_unique").on(t.factoryId, t.name),
    check("centers_name_check", lengthBetween(t.name, 3, 50)),
    check("centers_api_key_hash_check", isSha256Hex(t.apiKeyHash)),
  ],
);

/** Free-text messages from staff, reviewed in a future admin dashboard. */
export const supportRequests = sqliteTable(
  "support_requests",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    createdBy: text("created_by")
      .notNull()
      .references(() => userTable.id),
    message: text("message").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("support_requests_created_by_idx").on(t.createdBy),
    index("support_requests_created_at_idx").on(t.createdAt),
    check("support_requests_message_check", lengthBetween(t.message, 1, 2000)),
  ],
);
