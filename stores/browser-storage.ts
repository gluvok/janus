import type { PersistStorage, StorageValue } from "zustand/middleware";

type BrowserStorageKind = "localStorage" | "sessionStorage";

const lastSerializedByKey = new Map<string, string>();

/**
 * Persists JSON in Web Storage while catching quota errors, private-mode SecurityError,
 * and corrupt JSON so hydration and store actions never throw.
 */
export function browserStorage<S>(
  kind: BrowserStorageKind = "localStorage",
  options?: { skipUnchanged?: boolean },
): PersistStorage<S> {
  const skipUnchanged = options?.skipUnchanged ?? false;
  return {
    getItem: (name) => {
      if (typeof window === "undefined") return null;
      try {
        const raw = window[kind].getItem(name);
        if (!raw) {
          lastSerializedByKey.delete(name);
          return null;
        }
        const parsed: unknown = JSON.parse(raw);
        if (
          parsed === null ||
          typeof parsed !== "object" ||
          Array.isArray(parsed) ||
          !("state" in parsed)
        ) {
          return null;
        }
        if (skipUnchanged) lastSerializedByKey.set(name, raw);
        return parsed as StorageValue<S>;
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      if (typeof window === "undefined") return;
      try {
        const serialized = JSON.stringify(value);
        if (skipUnchanged && lastSerializedByKey.get(name) === serialized) return;
        window[kind].setItem(name, serialized);
        if (skipUnchanged) lastSerializedByKey.set(name, serialized);
      } catch {
        // Ignore quota / private-mode storage errors; in-memory state stays usable.
      }
    },
    removeItem: (name) => {
      if (typeof window === "undefined") return;
      try {
        lastSerializedByKey.delete(name);
        window[kind].removeItem(name);
      } catch {
        // Ignore storage errors during removal.
      }
    },
  };
}
