/**
 * Pages render only in the browser (`ssr = false`), and the persisted store reads its storage
 * synchronously when it is created, so saved table state is always loaded before a page renders.
 * Kept as a hook so callers need not change.
 */
export function useTableHydrated(): boolean {
  return true;
}
