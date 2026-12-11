import "server-only";
import type { NextResponse } from "next/server";
import { env } from "@/env";

// Photos are served from Supabase storage (older ones) and the R2 bucket (new ones); everything
// else comes from this origin.
const STORAGE_ORIGINS = [env.SUPABASE_URL, env.R2_PUBLIC_URL]
  .filter((url): url is string => Boolean(url))
  .map((url) => new URL(url).origin)
  .join(" ");

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  // Next.js inlines its bootstrap scripts; development also evaluates code for fast refresh.
  `script-src 'self' 'unsafe-inline'${env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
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

// The static security headers live in next.config.ts `headers()`, which also covers the assets
// this proxy skips; only the CSP, built from runtime storage origins, is set here.
export function applySecurityHeaders(response: NextResponse): NextResponse {
  // Report-only: violations are logged in the browser console and nothing is blocked. Switch
  // the header name to Content-Security-Policy once the console stays clean in production.
  response.headers.set("Content-Security-Policy-Report-Only", CONTENT_SECURITY_POLICY);
  return response;
}
