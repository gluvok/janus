import { defineHead } from "void";

// The panel keeps its password in browser state only, so the page has no loader.
export const ssr = false;

export const head = defineHead(() => ({
  title: "Admin",
  meta: [{ name: "robots", content: "noindex, nofollow" }],
}));
