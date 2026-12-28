import { afterEach, vi } from "vitest";

// Tests have no Upstash server: count every limit in this process's memory instead.
vi.mock("@/lib/rate-limit/limiter", async () => ({
  limiter: (await import("./helpers/memory-limiter.ts")).memoryLimiter,
}));

// No request scope under vitest: routes that read cookies() get a stub.
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

// Without globals, Testing Library can't unmount on its own, and a component left mounted by
// one test reacts to the next test's state. Node suites never load it.
if (typeof document !== "undefined") {
  // jsdom has none.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView ??= () => {};

  const { cleanup } = await import("@testing-library/react");
  afterEach(cleanup);
}
