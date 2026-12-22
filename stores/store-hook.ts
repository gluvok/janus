import { useStore, type StoreApi } from "zustand";

/** The hook components read a store with that is also used outside React. */
export function storeHook<S>(store: StoreApi<S>) {
  // Through useStore, so the call is recognisably a hook to React Compiler.
  return function useBoundStore<T>(selector: (state: S) => T): T {
    return useStore(store, selector);
  };
}
