// Reads change nothing; every other method (POST, PUT, PATCH, DELETE, or anything unusual) is a write.
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// Writes sent without a browser Origin: the device endpoint authenticates with x-api-key, and in
// dev the Node seed scripts upload photos.
const ORIGIN_EXEMPT = new Set(["POST /api/entries/automatic"]);
const DEV_ORIGIN_EXEMPT = new Set(["PUT /api/seed-photos"]);

/**
 * True for an `/api` write whose Origin is not this site, the check Server Actions had built in
 * (MIG/lib/api/request.ts). Browsers always send Origin on writes, so a missing one is refused too.
 * `path` is the guard's normalised path; exemptions use the raw one.
 */
export function isCrossOriginWrite(request: Request, path: string): boolean {
  const method = request.method.toUpperCase();
  if (SAFE_METHODS.has(method) || !path.startsWith("/api/")) return false;
  const url = new URL(request.url);
  // Exemptions match the raw path exactly, so a non-canonical variant gets the normal check.
  const route = `${method} ${url.pathname}`;
  if (ORIGIN_EXEMPT.has(route) || (import.meta.env.DEV && DEV_ORIGIN_EXEMPT.has(route))) {
    return false;
  }
  return request.headers.get("origin") !== url.origin;
}
