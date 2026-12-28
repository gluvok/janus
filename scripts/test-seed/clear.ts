/**
 * Clears existing records in dependency order, resets sequences, and removes the seeded
 * photos from storage.
 */

import { R2_BUCKET, clearR2Objects } from "../r2.ts";
import { supabase } from "../supabase.ts";

const TABLES_IN_CLEAR_ORDER = [
  "manual_changes",
  "automatic_changes",
  "manual_weighments",
  "automatic_weighments",
  "manual_entries",
  "automatic_entries",
  "sessions",
  "support_requests",
  "centers",
  "users",
  "factories",
] as const;

interface ClearDatabaseOptions {
  /**
   * Clear the entire R2 bucket instead of only seeded factory prefixes 1/ and 2/, and throw
   * instead of warning if sequence reset or R2 cleanup fails.
   */
  full?: boolean;
  /** Count table rows and every R2 object without modifying anything. */
  dryRun?: boolean;
}

export async function clearDatabase(options?: ClearDatabaseOptions): Promise<void> {
  const full = options?.full ?? false;
  const dryRun = options?.dryRun ?? false;

  if (dryRun) {
    console.log("🔍 [Dry Run] Counting existing records (nothing will be deleted)...");
    const counts = await Promise.all(
      TABLES_IN_CLEAR_ORDER.map(async (table) => {
        const { count, error } = await supabase
          .from(table)
          .select("*", { count: "exact", head: true });
        if (error) {
          throw new Error(`Failed to count table '${table}': ${error.message}`);
        }
        return { table, count: count ?? 0 };
      }),
    );
    for (const { table, count } of counts) {
      console.log(`  • ${table}: ${count} row(s)`);
    }

    const { listed } = await clearR2Objects({ dryRun: true });
    console.log(`  • R2 bucket '${R2_BUCKET}': ${listed} object(s)`);
    return;
  }

  console.log("🧹 [Clean Mode] Clearing all existing records in topological dependency order...");

  for (const table of TABLES_IN_CLEAR_ORDER) {
    const { error } = await supabase.from(table).delete().neq("id", 0);
    if (error) {
      throw new Error(`Failed to clear table '${table}': ${error.message}`);
    }
    console.log(`  ✓ Cleared table: ${table}`);
  }

  const { error: resetErr } = await supabase.rpc("reset_all_sequences");
  if (resetErr) {
    if (full) {
      throw new Error(`Failed to reset sequences via reset_all_sequences(): ${resetErr.message}`);
    }
    console.warn("  ⚠️ Could not invoke reset_all_sequences RPC:", resetErr.message);
  } else {
    console.log("  ✓ Reset all auto-increment sequences via reset_all_sequences().");
  }

  // The seed uploads under the prefixes of factories 1 and 2; trailing slashes avoid matching 10/ or 20/.
  for (const prefix of full ? [undefined] : ["1/", "2/"]) {
    const target = `R2 bucket '${R2_BUCKET}'${prefix ? ` prefix ${prefix}` : ""}`;
    try {
      const { deleted } = await clearR2Objects({ prefix });
      console.log(`  ✓ Cleared ${deleted} object(s) from ${target}.`);
    } catch (err) {
      if (full) throw err;
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`  ⚠️ Could not clear ${target}:`, message);
    }
  }
}
