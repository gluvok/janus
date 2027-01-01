import type { Column, RowData } from "@tanstack/react-table";
import {
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  ViewOffIcon,
} from "@hugeicons/core-free-icons";
import type { DataTableFeatures } from "./features";

/** A column header's menu: sort by it alone, add it to the sort, remove it, or hide it. */
export function ColumnSortMenu<TData extends RowData, TValue>({
  column,
  sortCount,
}: {
  column: Column<DataTableFeatures, TData, TValue>;
  sortCount: number;
}) {
  // `column` never changes identity, so compiler memoization would freeze the sort state below.
  "use no memo";
  const isSorted = column.getIsSorted();
  const hasMultipleSorts = sortCount > 1;

  return (
    <DropdownMenuContent align="start" className="w-48">
      <DropdownMenuGroup>
        <DropdownMenuItem onClick={() => column.toggleSorting(false, false)}>
          <HugeiconsIcon icon={ArrowUp01Icon} aria-hidden="true" />
          <span>{hasMultipleSorts ? "Sort Only: Ascending" : "Sort Ascending"}</span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => column.toggleSorting(true, false)}>
          <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
          <span>{hasMultipleSorts ? "Sort Only: Descending" : "Sort Descending"}</span>
        </DropdownMenuItem>

        {!isSorted && sortCount > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => column.toggleSorting(false, true)}>
              <HugeiconsIcon icon={ArrowUp01Icon} aria-hidden="true" />
              <span>Add to Sort: Ascending</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => column.toggleSorting(true, true)}>
              <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
              <span>Add to Sort: Descending</span>
            </DropdownMenuItem>
          </>
        ) : null}

        {isSorted && hasMultipleSorts ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => column.clearSorting()}>
              <HugeiconsIcon icon={Cancel01Icon} aria-hidden="true" />
              <span>Remove from Sort</span>
            </DropdownMenuItem>
          </>
        ) : null}

        {column.getCanHide() ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => column.toggleVisibility(false)}>
              <HugeiconsIcon icon={ViewOffIcon} aria-hidden="true" />
              <span>Hide</span>
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuGroup>
    </DropdownMenuContent>
  );
}
