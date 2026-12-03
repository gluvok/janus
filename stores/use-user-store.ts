import { createContext, useContext } from "react";
import { create, useStore } from "zustand";
import type { User } from "@/lib/schemas/users";

interface UserState {
  user: User | null;
  isInitialized: boolean;
  setUser: (user: User | null) => void;
}

/** The signed-in user as read on the server, used until BootingScreen has filled the store. */
export const SsrUserContext = createContext<User | null | undefined>(undefined);

/** For reads and writes outside React. Components use `useUserStore`. */
export const userStore = create<UserState>()((set) => ({
  user: null,
  isInitialized: false,
  setUser: (user) => set({ user, isInitialized: true }),
}));

export function useUserStore<T>(selector: (state: UserState) => T): T {
  const ssrUser = useContext(SsrUserContext);
  // Through useStore, so the call is recognisably a hook to React Compiler.
  return useStore(userStore, (state) =>
    selector(
      !state.isInitialized && ssrUser !== undefined
        ? { ...state, user: ssrUser, isInitialized: true }
        : state,
    ),
  );
}
