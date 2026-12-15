// The form reads ?next in the browser. The signed-in redirect away from /login lives in
// middleware/01.guard.ts, so this page has no loader.
export const ssr = false;
