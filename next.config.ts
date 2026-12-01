import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  experimental: {
    // The icon package re-exports thousands of icons from one entry file.
    optimizePackageImports: ["@hugeicons/core-free-icons"],
  },
};

export default nextConfig;
