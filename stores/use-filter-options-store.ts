import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { useFactoryStore } from "@/stores/use-factory-store";

export interface FilterOption {
  id: number;
  name: string;
}

interface FilterOptionsState {
  centers: FilterOption[] | null;
  users: FilterOption[] | null;
  /** The factory the lists belong to, so a different sign-in never reads them. */
  factoryId: number | null;
  setCenters: (centers: FilterOption[]) => void;
  setUsers: (users: FilterOption[]) => void;
  invalidateCenters: () => void;
  invalidateUsers: () => void;
}

const currentFactoryId = () => useFactoryStore.getState().factory?.id ?? null;

/**
 * Cache of the center and user lists behind the table filters, kept in session storage so a
 * reload shows the filters at once. They change only when a center is renamed or a user is
 * added, edited or removed, and those screens invalidate the list they touch. Each page load
 * also refreshes them in the background (see useFilterOptions).
 */
export const useFilterOptionsStore = create<FilterOptionsState>()(
  persist(
    (set) => ({
      centers: null,
      users: null,
      factoryId: null,
      setCenters: (centers) => set({ centers, factoryId: currentFactoryId() }),
      setUsers: (users) => set({ users, factoryId: currentFactoryId() }),
      invalidateCenters: () => set({ centers: null }),
      invalidateUsers: () => set({ users: null }),
    }),
    {
      name: "mesto_filter_options",
      storage: createJSONStorage(() =>
        typeof window !== "undefined"
          ? window.sessionStorage
          : {
              getItem: () => null,
              setItem: () => {},
              removeItem: () => {},
            },
      ),
      partialize: (state) => ({
        centers: state.centers,
        users: state.users,
        factoryId: state.factoryId,
      }),
      skipHydration: true,
    },
  ),
);

// The lists belong to one factory: drop them when the signed-in factory changes or signs out.
useFactoryStore.subscribe((state, previous) => {
  if (previous.factory && state.factory?.id !== previous.factory.id) {
    useFilterOptionsStore.setState({ centers: null, users: null, factoryId: null });
  }
});
