import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  cacheComponents: true,
  experimental: {
    // The icon package re-exports thousands of icons from one entry file.
    optimizePackageImports: ["@hugeicons/core-free-icons"],
  },
};

export default nextConfig;
