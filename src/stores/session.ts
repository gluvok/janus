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
  /** booting until the stored user is restored or the server answers. */
  status: "booting" | "signedOut" | "signedIn";
  check: () => Promise<void>;
  /** Resolves to an error message, or null on success. */
  login: (username: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
  signedOut: () => void;
};

/** Bumped by every check and logout, so a slow response can't undo a newer one. */
let requestSeq = 0;

// The user is kept in sessionStorage so a reload shows the dashboard at once; check() still asks
// the server, which owns the session cookie, and clears the stored user if it has expired.
export const useSession = create<SessionState>()(
  persist(
    (set, get) => ({
      user: null,
      status: "booting",

      async check() {
        const seq = ++requestSeq;
        try {
          const { user } = await fetch("/api/session");
          // A login or logout that started after this check owns the state now.
          if (seq !== requestSeq) return;
          set({ user, status: user ? "signedIn" : "signedOut" });
        } catch {
          if (seq !== requestSeq) return;
          // Offline or server error: keep a restored user, otherwise show the login form.
          if (get().status === "booting") set({ status: get().user ? "signedIn" : "signedOut" });
        }
      },

      async login(username, password) {
        try {
          await fetch("/api/login", { method: "POST", body: { username, password } });
        } catch (e) {
          if (!(e instanceof FetchError)) return "Sign-in failed, try again";
          // 400 is the request validator ("Validation failed"), not a message for people.
          if (e.status === 400) return "Enter your username and password";
          const data = e.data as { error?: unknown } | undefined;
          return typeof data?.error === "string" ? data.error : "Sign-in failed, try again";
        }
        await get().check();
        return get().user ? null : "Sign-in failed, try again";
      },

      async logout() {
        requestSeq++;
        try {
          await auth.signOut();
        } finally {
          get().signedOut();
        }
      },

      signedOut() {
        set({ user: null, status: "signedOut" });
      },
    }),
    {
      name: "janus-session",
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({ user: state.user }),
      // A stored user shows the dashboard straight away while check() confirms it.
      merge: (persisted, current) => {
        const user = (persisted as Partial<SessionState> | undefined)?.user ?? null;
        return { ...current, user, status: user ? "signedIn" : current.status };
      },
    },
  ),
);
