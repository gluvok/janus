import { useState } from "react";
import type { RowSelectionState } from "@tanstack/react-table";

/**
 * The table's row selection, cleared whenever `resetKey` changes (another page, search or
 * filter), so a bulk action never applies to rows that are no longer shown.
 */
export function useSelectionReset(resetKey: string) {
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    if (Object.keys(rowSelection).length > 0) {
      setRowSelection({});
    }
  }
  return [rowSelection, setRowSelection] as const;
}
