import { type SQLWrapper, sql } from "void/db";
import { text } from "void/schema-d1";

/** ISO-8601 UTC with milliseconds, e.g. 2026-12-12T08:30:00.000Z; sorts as text. */
export const nowIso = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const createdAt = () => text("created_at").notNull().default(nowIso);
export const updatedAt = () => text("updated_at").notNull().default(nowIso);

export const ENTRY_TYPES = ["in", "out", "void"] as const;
export const WEIGHMENT_TYPES = ["inbound", "outbound", "void", "split"] as const;
export const MANUAL_WEIGHMENT_TYPES = ["inbound", "outbound", "void"] as const;
export const CHANGE_ACTIONS = ["void", "plate_correction", "split"] as const;
export const MANUAL_CHANGE_ACTIONS = ["void", "plate_correction"] as const;
export const NO_PLATE = "NO_PLATE_DETECTED";

/** `column IN ('a', 'b')`: text({ enum }) is TypeScript-only, so the CHECK is the real guard. */
export const inList = (column: SQLWrapper, values: readonly string[]) =>
  sql`${column} IN (${sql.raw(values.map((v) => `'${v}'`).join(", "))})`;

/** Trimmed length between min and max. */
export const lengthBetween = (column: SQLWrapper, min: number, max: number) =>
  sql`length(trim(${column})) BETWEEN ${sql.raw(String(min))} AND ${sql.raw(String(max))}`;

/** Lowercase hex SHA-256; SQLite has no regex. */
export const isSha256Hex = (column: SQLWrapper) =>
  sql`length(${column}) = 64 AND ${column} NOT GLOB '*[^0-9a-f]*'`;

/** Whole positive integer; SQLite affinity would otherwise accept text or reals. */
export const isPositiveInt = (column: SQLWrapper, allowZero = false) =>
  sql`typeof(${column}) = 'integer' AND ${column} ${sql.raw(allowZero ? ">=" : ">")} 0`;

/** Vehicle plate: 8 to 11 characters after trimming. */
export const isPlate = (column: SQLWrapper) => lengthBetween(column, 8, 11);
