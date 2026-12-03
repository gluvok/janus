import { createJSONStorage } from "zustand/middleware";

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
