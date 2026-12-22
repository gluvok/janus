import { create } from "zustand";
import type { User } from "@/lib/schemas/users";
import { storeHook } from "./store-hook";

interface UserState {
  user: User | null;
  setUser: (user: User | null) => void;
}

/** For reads and writes outside React. Components use `useUserStore`. */
export const userStore = create<UserState>()((set) => ({
  user: null,
  setUser: (user) => set({ user }),
}));

export const useUserStore = storeHook(userStore);
