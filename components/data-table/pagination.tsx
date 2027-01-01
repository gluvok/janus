import { useId, useRef, useState } from "react";
import type { ReactTable, RowData } from "@tanstack/react-table";
import { ButtonGroup } from "@/components/ui/button-group";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FocusKeepingButton } from "@/components/forms/focus-keeping-button";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { PAGE_SIZES } from "@/lib/table/defaults";
import { cn, formatNumber } from "@/lib/utils";
import { type DataTableFeatures } from "./features";

const PAGE_SIZE_OPTIONS = PAGE_SIZES.map((n) => ({ label: String(n), value: n }));

function PageInput({
  currentPage,
  totalPages,
  loading,
  disabled,
  onPageChange,
}: {
  currentPage: number;
  totalPages: number;
  loading: boolean;
  disabled: boolean;
  onPageChange: (page: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const skipBlurCommitRef = useRef(false);

  const commit = () => {
    if (draft === null) return;
    const parsed = Number.parseInt(draft, 10);
    setDraft(null);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(totalPages, Math.max(1, parsed));
    if (clamped !== currentPage && !loading) onPageChange(clamped);
  };

  return (
    <Input
      type="text"
      name="page"
      inputMode="numeric"
      autoComplete="off"
      spellCheck={false}
      aria-label="Page"
      value={draft ?? String(currentPage)}
      disabled={disabled}
      onChange={(event) => setDraft(event.target.value.replace(/\D/g, ""))}
      onFocus={(event) => {
        skipBlurCommitRef.current = false;
        setDraft(String(currentPage));
        event.currentTarget.select();
      }}
      onBlur={() => {
        if (skipBlurCommitRef.current) {
          skipBlurCommitRef.current = false;
          return;
        }
        commit();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          // The typed page stays, to be entered once this one has loaded.
          if (loading) return;
          commit();
          event.currentTarget.select();
        } else if (event.key === "Escape") {
          skipBlurCommitRef.current = true;
          setDraft(null);
          event.currentTarget.blur();
        }
      }}
      className="h-7 w-12 px-1.5 text-center text-xs tabular-nums"
    />
  );
}

interface DataTablePaginationProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData>;
  loading: boolean;
  /** False until the first page arrives and after a failed one: there are no counts to show. */
  hasCount: boolean;
}

export function DataTablePagination<TData extends RowData>({
  table,
  loading,
  hasCount,
}: DataTablePaginationProps<TData>) {
  const pageSizeId = useId();
  const selectedCount = table.getSelectedRowModel().rows.length;
  const totalCount = table.getRowCount();
  const currentPage = table.state.pagination.pageIndex + 1;
  const totalPages = Math.max(1, table.getPageCount());
  const canGoBack = table.getCanPreviousPage();
  const canGoOn = table.getCanNextPage();
  const isBlocked = loading || !hasCount;
  // Dimmed but never inert or disabled, which would take the focus from the control just used. The
  // keyboard still reaches the controls, so each one ignores it until the page arrives.
  const fade = cn(
    "transition-opacity duration-150 ease-out",
    isBlocked && "opacity-40 pointer-events-none select-none",
  );

  return (
    <div className="flex flex-col items-center justify-between gap-2.5 px-0.5 pt-2 pb-3.5 sm:px-2.5 lg:flex-row lg:gap-3">
      <div
        role="status"
        className={cn(
          "w-full text-center text-xs text-muted-foreground lg:w-auto lg:min-w-48 lg:text-left tabular-nums",
          fade,
        )}
      >
        {selectedCount > 0 ? (
          <>
            <span className="font-medium text-foreground">{formatNumber(selectedCount)}</span>{" "}
            selected of{" "}
          </>
        ) : null}
        <span className="font-medium text-foreground">
          {hasCount ? formatNumber(totalCount) : "–"}
        </span>{" "}
        {hasCount && totalCount === 1 ? "result" : "results"}
      </div>
      <nav
        aria-label="Pagination"
        aria-busy={loading}
        className={cn(
          "flex w-full items-center justify-between gap-2 lg:w-auto lg:justify-end lg:gap-6",
          fade,
        )}
      >
        <div className="flex items-center gap-2">
          <label htmlFor={pageSizeId} className="whitespace-nowrap text-xs font-medium">
            <span className="sm:hidden">Rows</span>
            <span className="hidden sm:inline">Rows per Page</span>
          </label>
          <Select
            items={PAGE_SIZE_OPTIONS}
            value={table.state.pagination.pageSize}
            onValueChange={(val) => {
              if (val != null && !isBlocked) table.setPageSize(Number(val));
            }}
          >
            <SelectTrigger id={pageSizeId} className="h-7 text-xs tabular-nums">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="start" className="min-w-18">
              <SelectGroup>
                {PAGE_SIZE_OPTIONS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-1.5 whitespace-nowrap text-xs font-medium tabular-nums">
          <span>Page</span>
          <PageInput
            currentPage={currentPage}
            totalPages={totalPages}
            loading={isBlocked}
            // Not when a later page failed: disabling the field would take the focus from it.
            disabled={totalPages <= 1 && (hasCount || loading)}
            onPageChange={(page) => table.setPageIndex(page - 1)}
          />
          <span>of {hasCount ? formatNumber(totalPages) : "–"}</span>
        </div>
        <ButtonGroup aria-label="Pagination navigation">
          <FocusKeepingButton
            variant="outline"
            size="sm"
            // The whole group is dimmed while loading.
            className={cn("h-7 gap-1 px-2.5 text-xs", canGoBack && "data-disabled:opacity-100")}
            aria-label="Previous page"
            onClick={() => table.previousPage()}
            disabled={isBlocked || !canGoBack}
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
            <span className="hidden lg:inline">Previous</span>
          </FocusKeepingButton>
          <FocusKeepingButton
            variant="outline"
            size="sm"
            // The whole group is dimmed while loading.
            className={cn("h-7 gap-1 px-2.5 text-xs", canGoOn && "data-disabled:opacity-100")}
            aria-label="Next page"
            onClick={() => table.nextPage()}
            disabled={isBlocked || !canGoOn}
          >
            <span className="hidden lg:inline">Next</span>
            <HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
          </FocusKeepingButton>
        </ButtonGroup>
      </nav>
    </div>
  );
}
