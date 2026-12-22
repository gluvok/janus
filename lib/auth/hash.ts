// No "server-only" here: the CLI scripts import this under plain node, where it would throw.
import crypto from "node:crypto";

/** SHA-256 hex digest: how session tokens and center/factory API keys are stored. */
export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/** A new random API key, shown once; only its sha256Hex digest is stored. */
export function newApiKey(): string {
  return crypto.randomBytes(32).toString("hex");
}

/** New centers' keys: `plain` to show once, `rows` (digests only) to store. */
export function newCenterKeys(names: string[]): {
  plain: { name: string; api_key: string }[];
  rows: { name: string; api_key_hash: string }[];
} {
  const plain = names.map((name) => ({ name, api_key: newApiKey() }));
  return {
    plain,
    rows: plain.map(({ name, api_key }) => ({ name, api_key_hash: sha256Hex(api_key) })),
  };
}
