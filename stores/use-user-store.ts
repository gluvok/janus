import { use } from "react";
import { create, useStore } from "zustand";
import { SessionContext } from "./session-context";
import type { User } from "@/lib/schemas/users";

interface UserState {
  user: User | null;
  isInitialized: boolean;
  setUser: (user: User | null) => void;
}

/** For reads and writes outside React. Components use `useUserStore`. */
export const userStore = create<UserState>()((set) => ({
  user: null,
  isInitialized: false,
  setUser: (user) => set({ user, isInitialized: true }),
}));

export function useUserStore<T>(selector: (state: UserState) => T): T {
  const sessionPromise = use(SessionContext);
  const isInitialized = useStore(userStore, (state) => state.isInitialized);
  // Until SessionProvider has filled the store, read the server's session. This suspends until
  // the session streams in, so callers sit behind a <Suspense> boundary.
  const ssrUser =
    !isInitialized && sessionPromise ? (use(sessionPromise)?.user ?? null) : undefined;
  // Through useStore, so the call is recognisably a hook to React Compiler.
  return useStore(userStore, (state) =>
    selector(ssrUser !== undefined ? { ...state, user: ssrUser, isInitialized: true } : state),
  );
}
