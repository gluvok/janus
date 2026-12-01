import { create } from "zustand";
import { useFactoryStore } from "@/stores/use-factory-store";

export interface FilterOption {
  id: number;
  name: string;
}

interface FilterOptionsState {
  centers: FilterOption[] | null;
  users: FilterOption[] | null;
  setCenters: (centers: FilterOption[]) => void;
  setUsers: (users: FilterOption[]) => void;
  invalidateCenters: () => void;
  invalidateUsers: () => void;
}

/**
 * In-memory cache of the center and user lists behind the table filters. They change only
 * when a center is renamed or a user is added, edited or removed, and those screens
 * invalidate the list they touch. A page reload also clears it.
 */
export const useFilterOptionsStore = create<FilterOptionsState>((set) => ({
  centers: null,
  users: null,
  setCenters: (centers) => set({ centers }),
  setUsers: (users) => set({ users }),
  invalidateCenters: () => set({ centers: null }),
  invalidateUsers: () => set({ users: null }),
}));

// The lists belong to one factory: drop them when the signed-in factory changes or signs out.
useFactoryStore.subscribe((state, previous) => {
  if (previous.factory && state.factory?.id !== previous.factory.id) {
    useFilterOptionsStore.setState({ centers: null, users: null });
  }
});
