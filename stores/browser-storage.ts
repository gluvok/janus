import type { PersistStorage, StorageValue } from "zustand/middleware";

type BrowserStorageKind = "localStorage" | "sessionStorage";

/**
 * Persists JSON in Web Storage while catching quota errors, private-mode SecurityError,
 * and corrupt JSON so hydration and store actions never throw.
 */
export function browserStorage<S>(kind: BrowserStorageKind = "localStorage"): PersistStorage<S> {
  return {
    getItem: (name) => {
      if (typeof window === "undefined") return null;
      try {
        const raw = window[kind].getItem(name);
        return raw ? (JSON.parse(raw) as StorageValue<S>) : null;
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      if (typeof window === "undefined") return;
      try {
        window[kind].setItem(name, JSON.stringify(value));
      } catch {
        // Ignore quota / private-mode storage errors; in-memory state stays usable.
      }
    },
    removeItem: (name) => {
      if (typeof window === "undefined") return;
      try {
        window[kind].removeItem(name);
      } catch {
        // Ignore storage errors during removal.
      }
    },
  };
}
