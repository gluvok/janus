import { createContext, useContext } from "react";
import { create, useStore } from "zustand";
import type { Factory } from "@/lib/schemas/factory";

interface FactoryState {
  factory: Factory | null;
  isInitialized: boolean;
  setFactory: (factory: Factory | null) => void;
}

/** The factory as read on the server, used until BootingScreen has filled the store. */
export const SsrFactoryContext = createContext<Factory | null | undefined>(undefined);

/** For reads and writes outside React. Components use `useFactoryStore`. */
export const factoryStore = create<FactoryState>()((set) => ({
  factory: null,
  isInitialized: false,
  setFactory: (factory) => set({ factory, isInitialized: true }),
}));

export function useFactoryStore<T>(selector: (state: FactoryState) => T): T {
  const ssrFactory = useContext(SsrFactoryContext);
  // Through useStore, so the call is recognisably a hook to React Compiler.
  return useStore(factoryStore, (state) =>
    selector(
      !state.isInitialized && ssrFactory !== undefined
        ? { ...state, factory: ssrFactory, isInitialized: true }
        : state,
    ),
  );
}
