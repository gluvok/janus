import { R2_BUCKET } from "./r2.ts";
import { parseResetArgs } from "./reset-args.ts";
import { SUPABASE_URL } from "./supabase.ts";
import { clearDatabase } from "./test-seed/clear.ts";

async function main() {
  const { dryRun } = parseResetArgs(process.argv.slice(2), {
    supabaseUrl: SUPABASE_URL,
    r2Bucket: R2_BUCKET,
  });
  const mode = dryRun ? "DRY RUN" : "RESET";

  console.log("=================================================");
  console.log(`🧹 [${mode}] Mesto DB + Cloudflare R2 Reset`);
  console.log(`📡 Supabase Endpoint: ${SUPABASE_URL}`);
  console.log(`🪣 R2 Bucket: ${R2_BUCKET}`);
  console.log("=================================================");

  await clearDatabase({ allR2Objects: true, strict: true, dryRun });

  console.log("\nℹ️ pg_cron jobs are not accessible via Supabase REST.");
  console.log("   To also wipe pg_cron jobs/history, run scripts/reset.sql in the SQL Editor.");
}

main().catch((err) => {
  console.error("❌ Reset failed:", err);
  process.exit(1);
});
