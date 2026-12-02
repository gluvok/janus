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
}

const currentFactoryId = () => useFactoryStore.getState().factory?.id ?? null;

/**
 * The center and user lists behind the table filters as last fetched, kept in session storage
 * so a reload shows the filters at once while useFilterOptions fetches them again.
 */
export const useFilterOptionsStore = create<FilterOptionsState>()(
  persist(
    (set) => ({
      centers: null,
      users: null,
      factoryId: null,
      setCenters: (centers) => set({ centers, factoryId: currentFactoryId() }),
      setUsers: (users) => set({ users, factoryId: currentFactoryId() }),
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
