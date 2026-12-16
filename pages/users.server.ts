import { defineHead } from "void";

// The users table fetches its rows in the browser through TanStack Query, so skip server rendering.
export const ssr = false;

export const head = defineHead(() => ({
  title: "Users",
  meta: [
    { name: "description", content: "Configure system operators, roles, and access credentials." },
  ],
}));
