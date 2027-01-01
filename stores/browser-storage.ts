import type { PersistStorage, StorageValue } from "zustand/middleware";
import { isPlainObject } from "@/lib/is-plain-object";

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
        if (!isPlainObject(parsed) || !("state" in parsed)) return null;
        if (skipUnchanged) lastSerializedByKey.set(name, raw);
        return parsed as unknown as StorageValue<S>;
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

/**
 * The `migrate` of every saved store. Version 0 had today's shape, so it is kept for `merge`, which
 * validates whatever it is given; anything else starts again from the defaults.
 */
export function keepVersionZero<S>(saved: unknown, version: number): S {
  return (version === 0 ? saved : {}) as S;
}
