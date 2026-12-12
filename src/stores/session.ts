import { auth, fetch, FetchError } from "void/client";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type SessionUser = {
  name: string;
  role: "admin" | "manager" | "operator";
  factoryId: number;
};

type SessionState = {
  user: SessionUser | null;
  check: () => Promise<void>;
  /** Resolves to an error message, or null on success. */
  login: (username: string, password: string) => Promise<string | null>;
  /** Resolves to an error message, or null once the server session is gone. */
  logout: () => Promise<string | null>;
  signedOut: () => void;
};

/** Bumped by every check and logout, so a slow response can't undo a newer one. */
let requestSeq = 0;

// The user is kept in sessionStorage, which persist reads synchronously while the store is
// created, so a reload renders the dashboard at once. sessionStorage is per tab: a new tab starts
// on the login form until check() asks the server, which owns the session cookie, and corrects
// the stored user either way.
export const useSession = create<SessionState>()(
  persist(
    (set, get) => ({
      user: null,

      async check() {
        const seq = ++requestSeq;
        try {
          const { user } = await fetch("/api/session");
          // A login or logout that started after this check owns the state now.
          if (seq === requestSeq) set({ user });
        } catch {
          // Offline or server error: keep what is stored; the dashboard's 401 handles expiry.
        }
      },

      async login(username, password) {
        try {
          await fetch("/api/login", { method: "POST", body: { username, password } });
        } catch (e) {
          if (!(e instanceof FetchError)) return "Sign-in failed, try again";
          // The form validates with the same schema, so a 400 only comes from a stale client.
          if (e.status === 400) return "Check your username and password";
          const data = e.data as { error?: unknown } | undefined;
          return typeof data?.error === "string" ? data.error : "Sign-in failed, try again";
        }
        await get().check();
        return get().user ? null : "Sign-in failed, try again";
      },

      async logout() {
        try {
          // Better Auth resolves HTTP errors as { error }; only a network failure throws.
          const { error } = await auth.signOut();
          if (error) return "Couldn't sign out, try again";
        } catch {
          return "Couldn't sign out, try again";
        }
        requestSeq++;
        get().signedOut();
        return null;
      },

      signedOut() {
        set({ user: null });
      },
    }),
    {
      name: "janus-session",
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({ user: state.user }),
    },
  ),
);
