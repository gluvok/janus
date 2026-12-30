import type { CloudContextVariables } from "void";
import { create, useStore } from "zustand";

/** The signed-in user as the server shares it with pages (`useShared().user`). */
export type SessionUser = NonNullable<CloudContextVariables["shared"]["user"]>;

interface UserState {
  user: SessionUser | null;
  setUser: (user: SessionUser | null) => void;
}

/** For reads and writes outside React. Components use `useUserStore`. */
export const userStore = create<UserState>()((set) => ({
  user: null,
  setUser: (user) => set({ user }),
}));

export function useUserStore<T>(selector: (state: UserState) => T): T {
  // Through useStore, so the call is recognisably a hook to React Compiler.
  return useStore(userStore, selector);
}
