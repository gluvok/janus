import { useEffect } from "react";
import type { PaginationState } from "@tanstack/react-table";
import { useDataTableStore } from "@/stores/data-table";

/** Rows were removed since this page was chosen: steps back to the last page that has rows. */
export function useClampPage(
  tableId: string,
  pagination: PaginationState,
  loadedCount: number | undefined,
): void {
  useEffect(() => {
    if (loadedCount === undefined) return;
    const lastPageIndex = Math.max(0, Math.ceil(loadedCount / pagination.pageSize) - 1);
    if (pagination.pageIndex > lastPageIndex) {
      useDataTableStore
        .getState()
        .setTablePagination(tableId, (prev) => ({ ...prev, pageIndex: lastPageIndex }));
    }
  }, [loadedCount, pagination.pageIndex, pagination.pageSize, tableId]);
}
