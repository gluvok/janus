import type { NextConfig } from "next";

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
};

export default nextConfig;
