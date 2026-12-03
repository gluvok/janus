import { createJSONStorage } from "zustand/middleware";

/** localStorage in the browser; on the server, where nothing is persisted, a no-op stand-in. */
export function browserStorage<S>() {
  return createJSONStorage<S>(() =>
    typeof window !== "undefined"
      ? window.localStorage
      : {
          getItem: () => null,
          setItem: () => {},
          removeItem: () => {},
        },
  );
}
