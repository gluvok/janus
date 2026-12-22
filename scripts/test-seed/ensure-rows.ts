import { supabase } from "../supabase.ts";

type Row = Record<string, string | number>;

/**
 * Inserts the rows not already present, matched by a natural key, so the seed can run again
 * against a database that already holds them. Returns every row's id by key and the rows
 * inserted by this run.
 */
export async function ensureRows<T extends Row>(
  table: "factories" | "users" | "centers",
  rows: T[],
  match: { column: keyof T & string; keyOf: (row: T) => string },
): Promise<{ ids: Map<string, number>; created: (T & { id: number })[] }> {
  const column: string = match.column;
  const { data: existing, error: selectError } = await supabase
    .from(table)
    .select("*")
    .in(
      column,
      rows.map((row) => row[column]),
    );
  if (selectError) throw selectError;

  const ids = new Map<string, number>(existing.map((row) => [match.keyOf(row), row.id]));
  const missing: Row[] = rows.filter((row) => !ids.has(match.keyOf(row)));
  if (missing.length === 0) return { ids, created: [] };

  const { data: created, error: insertError } = await supabase
    .from(table)
    .insert(missing)
    .select("*");
  if (insertError) throw insertError;

  for (const row of created) ids.set(match.keyOf(row), row.id);
  return { ids, created };
}

export function requireId(ids: Map<string, number>, key: string): number {
  const id = ids.get(key);
  if (id === undefined) throw new Error(`Missing seeded row '${key}'.`);
  return id;
}
