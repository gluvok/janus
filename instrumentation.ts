/** Runs once per server instance, before it takes requests: fail at startup, not mid-request. */
export async function register() {
  // Loading env.ts validates every required variable and throws, naming any that are missing.
  await import("./env");
}
