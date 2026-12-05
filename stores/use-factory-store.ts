import { create, useStore } from "zustand";
import type { Factory } from "@/lib/schemas/factory";

interface FactoryState {
  factory: Factory | null;
  setFactory: (factory: Factory | null) => void;
}

/** For reads and writes outside React. Components use `useFactoryStore`. */
export const factoryStore = create<FactoryState>()((set) => ({
  factory: null,
  setFactory: (factory) => set({ factory }),
}));

export function useFactoryStore<T>(selector: (state: FactoryState) => T): T {
  // Through useStore, so the call is recognisably a hook to React Compiler.
  return useStore(factoryStore, selector);
}
