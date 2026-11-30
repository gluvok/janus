import { createContext, useContext } from "react";
import { create, type StoreApi, type UseBoundStore } from "zustand";
import type { Factory } from "@/app/settings/types";

interface FactoryState {
  factory: Factory | null;
  isInitialized: boolean;
  setFactory: (factory: Factory | null) => void;
}

export const SsrFactoryContext = createContext<Factory | null | undefined>(undefined);

const useFactoryBaseStore = create<FactoryState>((set) => ({
  factory: null,
  isInitialized: false,
  setFactory: (factory) => set({ factory, isInitialized: true }),
}));

function useFactoryStoreImpl(): FactoryState;
function useFactoryStoreImpl<T>(selector: (state: FactoryState) => T): T;
function useFactoryStoreImpl<T>(selector?: (state: FactoryState) => T) {
  const ssrFactory = useContext(SsrFactoryContext);
  const state = useFactoryBaseStore();
  const effectiveState: FactoryState =
    !state.isInitialized && ssrFactory !== undefined
      ? { ...state, factory: ssrFactory, isInitialized: true }
      : state;
  return selector ? selector(effectiveState) : effectiveState;
}

export const useFactoryStore: UseBoundStore<StoreApi<FactoryState>> = Object.assign(
  useFactoryStoreImpl,
  useFactoryBaseStore,
);
