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
    // Hydration is skipped on the server (`skipHydration`).
    () => false,
  );

  useEffect(() => {
    if (!useDataTableStore.persist.hasHydrated()) {
      void useDataTableStore.persist.rehydrate();
    }
  }, []);

  return hydrated;
}
