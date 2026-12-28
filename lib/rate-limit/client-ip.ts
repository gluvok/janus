import "server-only";
/**
 * The caller’s address as the proxy in front of the app reports it. x-real-ip is set by the
 * platform; failing that, the last x-forwarded-for entry is the hop our own proxy appended.
 * Earlier entries come from the client and can be forged, so they never pick a limit key.
 */
export function getClientIp(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const lastHop = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return lastHop || "unknown";
}
