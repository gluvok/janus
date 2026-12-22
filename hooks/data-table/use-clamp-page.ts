import { useEffect } from "react";
import type { PaginationState, Updater } from "@tanstack/react-table";

/** Rows were removed since this page was chosen: steps back to the last page that has rows. */
export function useClampPage(
  pagination: PaginationState,
  loadedCount: number | undefined,
  setPagination: (updater: Updater<PaginationState>) => void,
): void {
  useEffect(() => {
    if (loadedCount === undefined) return;
    const lastPageIndex = Math.max(0, Math.ceil(loadedCount / pagination.pageSize) - 1);
    if (pagination.pageIndex > lastPageIndex) {
      setPagination((prev) => ({ ...prev, pageIndex: lastPageIndex }));
    }
  }, [loadedCount, pagination.pageIndex, pagination.pageSize, setPagination]);
}
