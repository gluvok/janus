import { defineHead } from "void";

// The table fetches its rows in the browser through TanStack Query, so skip server rendering.
export const ssr = false;

export const head = defineHead(() => ({
  title: "Entries",
  meta: [
    {
      name: "description",
      content: "View and manage automatic and manual scale readings and vehicle plate entries.",
    },
  ],
}));
