import "server-only";
import type { NextResponse } from "next/server";

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "X-DNS-Prefetch-Control": "off",
};

// Photos are served from Supabase storage (older ones) and the R2 bucket (new ones); everything
// else comes from this origin.
const STORAGE_ORIGINS = [process.env.SUPABASE_URL, process.env.R2_PUBLIC_URL]
  .filter((url): url is string => Boolean(url))
  .map((url) => new URL(url).origin)
  .join(" ");

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  // Next.js inlines its bootstrap scripts; development also evaluates code for fast refresh.
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${STORAGE_ORIGINS}`.trim(),
  "font-src 'self' data:",
  `connect-src 'self' ${STORAGE_ORIGINS}`.trim(),
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

export function applySecurityHeaders(response: NextResponse): NextResponse {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  // Report-only: violations are logged in the browser console and nothing is blocked. Switch
  // the header name to Content-Security-Policy once the console stays clean in production.
  response.headers.set("Content-Security-Policy-Report-Only", CONTENT_SECURITY_POLICY);
  if (process.env.NODE_ENV === "production") {
    response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  return response;
}
