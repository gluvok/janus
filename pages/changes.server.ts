import { defineHead } from "void";

// The table fetches its rows in the browser through TanStack Query, so skip server rendering.
export const ssr = false;

export const head = defineHead(() => ({
  title: "Changes",
  meta: [
    {
      name: "description",
      content: "Voids and plate corrections on entries and weighments, with reasons.",
    },
  ],
}));
