import { useEffect, useSyncExternalStore } from "react";
import { useDataTableStore } from "./store";

function subscribeToHydration(onChange: () => void) {
  const unsubHydrate = useDataTableStore.persist.onHydrate(onChange);
  const unsubFinishHydration = useDataTableStore.persist.onFinishHydration(onChange);
  return () => {
    unsubHydrate();
    unsubFinishHydration();
  };
}

export function useTableHydrated(): boolean {
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    () => useDataTableStore.persist.hasHydrated(),
    // The server never sees the saved state in localStorage.
    () => false,
  );

  useEffect(() => {
    if (!useDataTableStore.persist.hasHydrated()) {
      void useDataTableStore.persist.rehydrate();
    }
  }, []);

  return hydrated;
}
