import { createContext, useContext } from "react";
import { create, type StoreApi, type UseBoundStore } from "zustand";
import type { User } from "@/app/users/types";

interface UserState {
  user: User | null;
  isInitialized: boolean;
  setUser: (user: User | null) => void;
  setInitialized: (initialized: boolean) => void;
}

export const SsrUserContext = createContext<User | null | undefined>(undefined);

const useUserBaseStore = create<UserState>((set) => ({
  user: null,
  isInitialized: false,
  setUser: (user) => set({ user, isInitialized: true }),
  setInitialized: (isInitialized) => set({ isInitialized }),
}));

function useUserStoreImpl(): UserState;
function useUserStoreImpl<T>(selector: (state: UserState) => T): T;
function useUserStoreImpl<T>(selector?: (state: UserState) => T) {
  const ssrUser = useContext(SsrUserContext);
  const state = useUserBaseStore();
  const effectiveState: UserState =
    !state.isInitialized && ssrUser !== undefined
      ? { ...state, user: ssrUser, isInitialized: true }
      : state;
  return selector ? selector(effectiveState) : effectiveState;
}

export const useUserStore: UseBoundStore<StoreApi<UserState>> = Object.assign(
  useUserStoreImpl,
  useUserBaseStore,
);
