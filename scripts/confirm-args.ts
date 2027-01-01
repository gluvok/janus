export interface ConfirmTargets {
  supabaseUrl: string;
  r2Bucket: string;
}

/**
 * Reads the flags of a script that writes to a whole project: its own on/off flag, spelled as any
 * of `flags`, and the targets typed back with --confirm=<host> and --confirm-r2=<bucket>.
 * `missingHost` and `missingBucket` hold the flag to ask for, or nothing once it matches.
 */
export function parseConfirmedArgs(
  args: readonly string[],
  { supabaseUrl, r2Bucket }: ConfirmTargets,
  flags: readonly string[],
  usage: (host: string) => string,
): { host: string; flagged: boolean; missingHost: string[]; missingBucket: string[] } {
  const host = new URL(supabaseUrl).hostname;
  const hostFlag = `--confirm=${host}`;
  const bucketFlag = `--confirm-r2=${r2Bucket}`;

  let flagged = false;
  let typedHost: string | undefined;
  let typedBucket: string | undefined;

  for (const arg of args) {
    if (flags.includes(arg)) {
      flagged = true;
    } else if (arg.startsWith("--confirm=")) {
      typedHost = arg;
    } else if (arg.startsWith("--confirm-r2=")) {
      typedBucket = arg;
    } else {
      throw new Error(`Unknown argument "${arg}". Usage: ${usage(host)}`);
    }
  }

  return {
    host,
    flagged,
    missingHost: typedHost === hostFlag ? [] : [hostFlag],
    missingBucket: typedBucket === bucketFlag ? [] : [bucketFlag],
  };
}
