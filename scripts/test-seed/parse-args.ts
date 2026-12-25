/**
 * Validates CLI flags for scripts/test-seed. Every run creates admin accounts whose passwords are
 * published in this repo, so it needs the target's hostname typed back with --confirm=<host>.
 * --clean (or --reset) also deletes every row and the seeded photo folders, so it needs the
 * bucket typed back too, with --confirm-r2=<bucket>.
 */
export function parseTestSeedArgs(
  args: readonly string[],
  targets: { supabaseUrl: string; r2Bucket: string },
): { clean: boolean } {
  const host = new URL(targets.supabaseUrl).hostname;
  const { r2Bucket } = targets;

  let clean = false;
  let confirmHost: string | undefined;
  let confirmR2: string | undefined;

  for (const arg of args) {
    if (arg === "--clean" || arg === "--reset") {
      clean = true;
    } else if (arg.startsWith("--confirm=")) {
      confirmHost = arg.slice("--confirm=".length);
    } else if (arg.startsWith("--confirm-r2=")) {
      confirmR2 = arg.slice("--confirm-r2=".length);
    } else {
      throw new Error(
        `Unknown argument "${arg}". Usage: --confirm=${host} to seed, or --clean --confirm=${host} --confirm-r2=${r2Bucket} to wipe first`,
      );
    }
  }

  const missing: string[] = [];
  if (confirmHost !== host) missing.push(`--confirm=${host}`);
  if (clean && confirmR2 !== r2Bucket) missing.push(`--confirm-r2=${r2Bucket}`);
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
