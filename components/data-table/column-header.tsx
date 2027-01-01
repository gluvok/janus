import { useRef } from "react";
import type { Column, RowData } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowUp01Icon, Sorting05Icon } from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { ColumnSortMenu } from "./column-sort-menu";
import { columnDisplay, type DataTableFeatures } from "./features";

function HeaderLabel({ icon, title }: { icon?: AppIcon; title: string }) {
  return (
    <>
      {icon ? (
        <HugeiconsIcon
          icon={icon}
          className="size-3.5 text-muted-foreground"
          data-icon="inline-start"
          aria-hidden="true"
        />
      ) : null}
      <span>{title}</span>
    </>
  );
}

/** Every column's default header: the title and icon from its meta, with its sort menu. */
export function DataTableColumnHeader<TData extends RowData, TValue = unknown>({
  column,
}: {
  column: Column<DataTableFeatures, TData, TValue>;
}) {
  // `column` never changes identity, so compiler memoization would freeze the sort state below.
  "use no memo";
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { title, icon } = columnDisplay(column.id, column.columnDef.meta);

  if (!column.getCanSort()) {
    return (
      <div className="flex items-center gap-1.5 text-xs font-medium">
        <HeaderLabel icon={icon} title={title} />
      </div>
    );
  }

  const isSorted = column.getIsSorted();
  const sortIndex = column.getSortIndex();
  const sortCount = column.table.atoms.sorting.get().length;

  return (
    <div className="flex items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={triggerRef}
          // The menu opens on mousedown, so a shift-click (add to sort) stops it there.
          onMouseDown={(e) => {
            if (e.shiftKey) e.preventBaseUIHandler();
          }}
          onClick={(e) => {
            if (e.shiftKey) column.toggleSorting(undefined, true);
          }}
          render={
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2 h-7 gap-1 px-2 text-xs data-popup-open:bg-accent"
            >
              <HeaderLabel icon={icon} title={title} />
              {isSorted === "desc" ? (
                <HugeiconsIcon icon={ArrowDown01Icon} data-icon="inline-end" aria-hidden="true" />
              ) : isSorted === "asc" ? (
                <HugeiconsIcon icon={ArrowUp01Icon} data-icon="inline-end" aria-hidden="true" />
              ) : (
                <HugeiconsIcon
                  icon={Sorting05Icon}
                  data-icon="inline-end"
                  className="text-muted-foreground/70"
                  aria-hidden="true"
                />
              )}
              {sortCount > 1 && sortIndex >= 0 ? (
                <span className="flex size-3.5 items-center justify-center rounded-full bg-primary/15 text-2xs font-semibold tabular-nums text-primary">
                  <span aria-hidden="true">{sortIndex + 1}</span>
                  <span className="sr-only">(sort priority {sortIndex + 1})</span>
                </span>
              ) : null}
            </Button>
          }
        />
        <ColumnSortMenu column={column} sortCount={sortCount} triggerRef={triggerRef} />
      </DropdownMenu>
    </div>
  );
}
