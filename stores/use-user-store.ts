import { create, useStore } from "zustand";
import type { User } from "@/lib/schemas/users";

interface UserState {
  user: User | null;
  setUser: (user: User | null) => void;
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
