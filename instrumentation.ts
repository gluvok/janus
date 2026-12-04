// Server variables without which requests fail. Upstash (rate limits fall back to memory) and
// ADMIN_PANEL_PASSWORD (the onboarding panel stays locked) are optional.
const REQUIRED_ENV = [
  "SUPABASE_URL",
  "SUPABASE_SECRET_KEY",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "R2_PUBLIC_URL",
] as const;

/** Runs once per server instance, before it takes requests: fail at startup, not mid-request. */
export function register() {
  const missing = REQUIRED_ENV.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
}
