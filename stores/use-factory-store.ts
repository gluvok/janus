import { use } from "react";
import { create, useStore } from "zustand";
import { SessionContext } from "./session-context";
import type { Factory } from "@/lib/schemas/factory";

interface FactoryState {
  factory: Factory | null;
  isInitialized: boolean;
  setFactory: (factory: Factory | null) => void;
}

/** For reads and writes outside React. Components use `useFactoryStore`. */
export const factoryStore = create<FactoryState>()((set) => ({
  factory: null,
  isInitialized: false,
  setFactory: (factory) => set({ factory, isInitialized: true }),
}));

export function useFactoryStore<T>(selector: (state: FactoryState) => T): T {
  const sessionPromise = use(SessionContext);
  const isInitialized = useStore(factoryStore, (state) => state.isInitialized);
  // Until SessionProvider has filled the store, read the server's session. This suspends until
  // the session streams in, so callers sit behind a <Suspense> boundary.
  const ssrFactory =
    !isInitialized && sessionPromise ? (use(sessionPromise)?.factory ?? null) : undefined;
  // Through useStore, so the call is recognisably a hook to React Compiler.
  return useStore(factoryStore, (state) =>
    selector(
      ssrFactory !== undefined ? { ...state, factory: ssrFactory, isInitialized: true } : state,
    ),
  );
}
