import type { NextConfig } from "next";

// Static security headers. Set here rather than in the proxy so they also reach the static
// assets and image routes the proxy matcher skips. The CSP stays in the proxy because it is
// built from runtime storage origins.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  reactCompiler: {
    // Fail the build on code the compiler cannot safely compile, rather than skipping it.
    panicThreshold: "critical_errors",
  },
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // The icon package re-exports thousands of icons from one entry file.
    optimizePackageImports: ["@hugeicons/core-free-icons"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
