import { defineHead } from "void";

// The form reads ?next in the browser. The signed-in redirect away from /login lives in
// middleware/01.guard.ts, so this page has no loader.
export const ssr = false;

export const head = defineHead(() => ({
  title: "Login",
  meta: [{ name: "description", content: "Login to Mesto Automations Platform" }],
}));
