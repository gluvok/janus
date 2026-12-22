import { create } from "zustand";
import type { Factory } from "@/lib/schemas/factory";
import { storeHook } from "./store-hook";

interface FactoryState {
  factory: Factory | null;
  setFactory: (factory: Factory | null) => void;
}

/** For reads and writes outside React. Components use `useFactoryStore`. */
export const factoryStore = create<FactoryState>()((set) => ({
  factory: null,
  setFactory: (factory) => set({ factory }),
}));

export const useFactoryStore = storeHook(factoryStore);
