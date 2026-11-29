import type { NextConfig } from "next";

// ponytail: frame-ancestors only; a full script CSP needs nonces for Next inline scripts — add when there's a reason.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Don't let `next dev` write its Next.js agent block into AGENTS.md; the guidelines there are ours.
  agentRules: false,
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      // Browsers check sw.js for a new version themselves; never let a cache sit in front of that.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default nextConfig;
