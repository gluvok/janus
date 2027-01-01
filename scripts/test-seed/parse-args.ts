import { parseConfirmedArgs, type ConfirmTargets } from "../confirm-args.ts";

/**
 * Validates CLI flags for scripts/test-seed. Every run creates admin accounts whose passwords are
 * published in this repo, so it needs the target's hostname typed back with --confirm=<host>.
 * --clean (or --reset) also deletes every row and the seeded photo folders, so it needs the
 * bucket typed back too, with --confirm-r2=<bucket>.
 */
export function parseTestSeedArgs(
  args: readonly string[],
  targets: ConfirmTargets,
): { clean: boolean } {
  const { r2Bucket } = targets;
  const {
    host,
    flagged: clean,
    missingHost,
    missingBucket,
  } = parseConfirmedArgs(
    args,
    targets,
    ["--clean", "--reset"],
    (host) =>
      `--confirm=${host} to seed, or --clean --confirm=${host} --confirm-r2=${r2Bucket} to wipe first`,
  );

  const missing = [...missingHost, ...(clean ? missingBucket : [])];
  if (missing.length > 0) {
    const wipe = clean
      ? `deletes every row in ${host} and the photo folders 1/ and 2/ in R2 bucket "${r2Bucket}", then `
      : "";
    throw new Error(
      `This ${wipe}creates admin accounts with published passwords in ${host} and uploads photos to R2 bucket "${r2Bucket}". Re-run with ${missing.join(" ")} if that is intended.`,
    );
  }

  return { clean };
}
