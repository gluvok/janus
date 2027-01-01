import { parseConfirmedArgs, type ConfirmTargets } from "./confirm-args.ts";

/**
 * Validates CLI flags for scripts/reset.ts. Deleting every row in Postgres and every object in
 * Cloudflare R2 requires both targets typed back with --confirm=<host> and --confirm-r2=<bucket>,
 * unless running with --dry-run.
 */
export function parseResetArgs(
  args: readonly string[],
  targets: ConfirmTargets,
): { dryRun: boolean } {
  const { r2Bucket } = targets;
  const {
    host,
    flagged: dryRun,
    missingHost,
    missingBucket,
  } = parseConfirmedArgs(
    args,
    targets,
    ["--dry-run"],
    (host) => `--dry-run or --confirm=${host} --confirm-r2=${r2Bucket}`,
  );

  const missing = [...missingHost, ...missingBucket];
  if (!dryRun && missing.length > 0) {
    throw new Error(
      `This deletes every row in ${host} and every object in R2 bucket "${r2Bucket}". Re-run with ${missing.join(" ")} (or --dry-run to preview).`,
    );
  }

  return { dryRun };
}
