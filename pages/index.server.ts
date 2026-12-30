import { defineHead } from "void";

// The dashboard numbers come from GET /api/dashboard in the browser, so skip server rendering.
export const ssr = false;

export const head = defineHead(() => ({ title: "Home" }));
