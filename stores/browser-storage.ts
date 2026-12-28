import { createJSONStorage } from "zustand/middleware";

type BrowserStorageKind = "localStorage" | "sessionStorage";

export function browserStorage<S>(kind: BrowserStorageKind = "localStorage") {
  return createJSONStorage<S>(() =>
    typeof window !== "undefined"
      ? window[kind]
      : {
          getItem: () => null,
          setItem: () => {},
          removeItem: () => {},
        },
  );
}
