/**
 * Whether this run should clear the database first. Clearing deletes every row in every
 * table of whatever project SUPABASE_URL points at, so it needs the target's hostname
 * typed back with --confirm.
 */
export function cleanTarget(args: readonly string[], supabaseUrl: string): boolean {
  if (!args.includes("--clean") && !args.includes("--reset")) return false;

  const host = new URL(supabaseUrl).hostname;
  if (!args.includes(`--confirm=${host}`)) {
    throw new Error(
      `--clean deletes every row in ${host}. Re-run with --confirm=${host} if that is intended.`,
    );
  }
  return true;
}
