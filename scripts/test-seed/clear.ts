/**
 * Clears existing records in topological order, resets sequences,
 * and clears test storage assets in the 'mesto' bucket.
 */

import { supabase } from "../supabase.ts";
import { TABLES_IN_CLEAR_ORDER } from "./constants.ts";

const STORAGE_LIST_LIMIT = 1000;

export async function clearDatabase(): Promise<void> {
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
    console.warn("  ⚠️ Could not invoke reset_all_sequences RPC:", resetErr.message);
  } else {
    console.log("  ✓ Reset all auto-increment sequences via reset_all_sequences().");
  }

  // Clear existing storage files in 'mesto' bucket for factory prefixes 1 and 2.
  // list() returns 100 objects by default, fewer than the seed uploads under one prefix.
  for (const prefix of ["1", "2"]) {
    const { data: files, error: listErr } = await supabase.storage
      .from("mesto")
      .list(prefix, { limit: STORAGE_LIST_LIMIT });
    if (listErr) {
      console.warn(`  ⚠️ Could not list 'mesto' bucket prefix ${prefix}/:`, listErr.message);
      continue;
    }
    if (files.length === 0) continue;

    const filePaths = files.map((f) => `${prefix}/${f.name}`);
    const { error: removeErr } = await supabase.storage.from("mesto").remove(filePaths);
    if (removeErr) {
      console.warn(`  ⚠️ Could not clear 'mesto' bucket prefix ${prefix}/:`, removeErr.message);
      continue;
    }
    console.log(`  ✓ Cleared ${filePaths.length} objects from 'mesto' bucket prefix: ${prefix}/`);
  }
}
