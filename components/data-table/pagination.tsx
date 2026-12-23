import type { ReactTable, RowData } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { cn, formatNumber } from "@/lib/utils";
import { type DataTableFeatures } from "./features";

const toOptions = (values: number[]) => values.map((n) => ({ label: String(n), value: n }));

const PAGE_SIZE_OPTIONS = toOptions([15, 30, 45, 60]);

function CompactSelect({
  label,
  items,
  value,
  onValueChange,
  disabled,
  contentClassName,
  align,
}: {
  /** Names the select, whose visible text is beside it. */
  label: string;
  items: Array<{ label: string; value: number }>;
  value: number;
  onValueChange: (value: number) => void;
  disabled?: boolean;
  contentClassName: string;
  align: "start" | "center";
}) {
  return (
    <Select
      items={items}
      value={value}
      onValueChange={(val) => {
        if (val != null) onValueChange(Number(val));
      }}
      disabled={disabled}
    >
      <SelectTrigger aria-label={label} className="h-7 text-xs tabular-nums">
        <SelectValue />
      </SelectTrigger>
      <SelectContent align={align} className={contentClassName}>
        <SelectGroup>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

interface DataTablePaginationProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData>;
  loading: boolean;
}

export function DataTablePagination<TData extends RowData>({
  table,
  loading,
}: DataTablePaginationProps<TData>) {
  const selectedCount = table.getFilteredSelectedRowModel().rows.length;
  const totalCount = table.getRowCount();
  const currentPage = table.state.pagination.pageIndex + 1;
  const totalPages = Math.max(1, table.getPageCount());

  const pageOptions = toOptions(Array.from({ length: totalPages }, (_, i) => i + 1));

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-between gap-2.5 px-0.5 pt-2 pb-3.5 sm:px-2.5 lg:flex-row lg:gap-3 transition-opacity duration-150",
        loading && "opacity-40 pointer-events-none select-none",
      )}
    >
      <div
        role="status"
        className="w-full text-center text-xs text-muted-foreground lg:w-auto lg:min-w-48 lg:text-left tabular-nums"
      >
        {selectedCount > 0 && (
          <>
            <span className="font-medium text-foreground">{selectedCount}</span> selected of{" "}
          </>
        )}
        <span className="font-medium text-foreground">{formatNumber(totalCount)}</span>{" "}
        {totalCount === 1 ? "result" : "results"}
      </div>
      <div className="flex w-full items-center justify-between gap-2 lg:w-auto lg:justify-end lg:gap-6">
        <div className="flex items-center gap-2">
          <p className="text-xs font-medium">
            <span className="sm:hidden">Rows</span>
            <span className="hidden sm:inline">Rows per page</span>
          </p>
          <CompactSelect
            label="Rows per page"
            items={PAGE_SIZE_OPTIONS}
            value={table.state.pagination.pageSize}
            onValueChange={(size) => table.setPageSize(size)}
            align="start"
            contentClassName="min-w-18"
          />
        </div>
        <div className="flex items-center gap-1.5 text-xs font-medium">
          <span>Page</span>
          <CompactSelect
            label="Page"
            items={pageOptions}
            value={currentPage}
            onValueChange={(page) => table.setPageIndex(page - 1)}
            disabled={totalPages <= 1}
            align="center"
            contentClassName="min-w-16 max-h-48"
          />
          <span>of {totalPages}</span>
        </div>
        <ButtonGroup aria-label="Pagination navigation">
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1 px-2.5 text-xs"
            aria-label="Previous page"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" />
            <span className="hidden lg:inline">Previous</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1 px-2.5 text-xs"
            aria-label="Next page"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            <span className="hidden lg:inline">Next</span>
            <HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" />
          </Button>
        </ButtonGroup>
      </div>
    </div>
  );
}
