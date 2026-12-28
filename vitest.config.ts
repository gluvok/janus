import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      // Before "@", which would otherwise match first.
      "@/env": `${import.meta.dirname}/tests/stubs/env.ts`,
      "@": import.meta.dirname,
      "server-only": `${import.meta.dirname}/tests/stubs/server-only.ts`,
    },
  },
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    setupFiles: ["tests/setup.ts"],
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
  },
});
