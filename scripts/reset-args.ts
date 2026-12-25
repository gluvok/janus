/**
 * Validates CLI flags for scripts/reset.ts. Deleting every row in Postgres and every object in
 * Cloudflare R2 requires both targets typed back with --confirm=<host> and --confirm-r2=<bucket>,
 * unless running with --dry-run.
 */
export function parseResetArgs(
  args: readonly string[],
  targets: { supabaseUrl: string; r2Bucket: string },
): { dryRun: boolean } {
  const host = new URL(targets.supabaseUrl).hostname;
  const { r2Bucket } = targets;

  let dryRun = false;
  let confirmHost: string | undefined;
  let confirmR2: string | undefined;

  for (const arg of args) {
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg.startsWith("--confirm=")) {
      confirmHost = arg.slice("--confirm=".length);
    } else if (arg.startsWith("--confirm-r2=")) {
      confirmR2 = arg.slice("--confirm-r2=".length);
    } else {
      throw new Error(
        `Unknown argument "${arg}". Usage: --dry-run or --confirm=${host} --confirm-r2=${r2Bucket}`,
      );
    }
  }

  if (!dryRun) {
    const missing: string[] = [];
    if (confirmHost !== host) missing.push(`--confirm=${host}`);
    if (confirmR2 !== r2Bucket) missing.push(`--confirm-r2=${r2Bucket}`);
    if (missing.length > 0) {
      throw new Error(
        `This deletes every row in ${host} and every object in R2 bucket "${r2Bucket}". Re-run with ${missing.join(" ")} (or --dry-run to preview).`,
      );
    }
  }

  return { dryRun };
}
