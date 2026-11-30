"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { DialogIconBadge } from "@/components/form-primitives";
import { toast } from "@/components/ui/toast";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  CircleMinusIcon,
  Copy01Icon,
  Delete02Icon,
  Edit01Icon,
  Loading03Icon,
  MoreHorizontalIcon,
  PrinterIcon,
  Tick02Icon,
  ViewIcon,
} from "@hugeicons/core-free-icons";

function useCopyAction(text: string, label: string) {
  return React.useCallback(() => {
    navigator.clipboard.writeText(text);
    toast.add({
      type: "success",
      title: "Copied to Clipboard",
      description: `${label} copied.`,
    });
  }, [text, label]);
}

function ActionsTrigger() {
  return (
    <DropdownMenuTrigger
      render={
        <Button
          variant="ghost"
          size="icon-xs"
          className="size-7 text-muted-foreground hover:text-foreground"
        >
          <HugeiconsIcon icon={MoreHorizontalIcon} className="size-3.5" />
          <span className="sr-only">Open actions menu</span>
        </Button>
      }
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Row Details (view icon shown before the actions menu on every table)       */
/* -------------------------------------------------------------------------- */

export interface RowDetailsButtonProps {
  /** Short record name, e.g. "Weighment #26". */
  title: string;
  /**
   * Renders the record's details view; only called while the dialog is open. Receives the
   * Print PDF button (when printing applies) to place beside the record's headline.
   */
  renderDetails: (printAction?: React.ReactNode) => React.ReactNode;
  /** When set, a Print PDF button is passed to `renderDetails`. */
  onPrint?: () => void;
  isPrinting?: boolean;
  /** Printing is not allowed for this record (e.g. it is void). */
  printUnavailable?: boolean;
}

/** Eye button that opens a read-only details dialog for the row. */
export function RowDetailsButton({
  title,
  renderDetails,
  onPrint,
  isPrinting = false,
  printUnavailable = false,
}: RowDetailsButtonProps) {
  const [open, setOpen] = React.useState(false);
  const [showPrintNote, setShowPrintNote] = React.useState(false);
  const titleRef = React.useRef<HTMLHeadingElement>(null);

  return (
    <>
      <Button
        variant="ghost"
        size="icon-xs"
        onClick={() => {
          setShowPrintNote(false);
          setOpen(true);
        }}
        className="size-7 text-muted-foreground hover:text-foreground"
        title="View details"
      >
        <HugeiconsIcon icon={ViewIcon} className="size-3.5" />
        <span className="sr-only">View details</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="gap-3 sm:max-w-lg" initialFocus={titleRef}>
          <DialogHeader>
            <DialogTitle
              ref={titleRef}
              tabIndex={-1}
              className="pr-8 text-xs font-medium text-muted-foreground outline-none"
            >
              {title}
            </DialogTitle>
            <DialogDescription className="sr-only">Details for {title}.</DialogDescription>
          </DialogHeader>
          {showPrintNote && (
            <p className="rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-2xs text-muted-foreground">
              {title} is marked as void, so its slip can&apos;t be printed.
            </p>
          )}
          {open &&
            renderDetails(
              onPrint ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={printUnavailable ? () => setShowPrintNote(true) : onPrint}
                  disabled={isPrinting}
                  aria-disabled={printUnavailable || undefined}
                  className={cn("h-8 gap-1.5 text-xs", printUnavailable && "text-muted-foreground")}
                >
                  <HugeiconsIcon
                    icon={isPrinting ? Loading03Icon : PrinterIcon}
                    className={cn(
                      "size-3.5",
                      !printUnavailable && "text-primary",
                      isPrinting && "animate-spin",
                    )}
                    data-icon="inline-start"
                  />
                  <span>{isPrinting ? "Preparing…" : "Print PDF"}</span>
                </Button>
              ) : undefined,
            )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Operations Row Action (Entries & Weighments)                               */
/* -------------------------------------------------------------------------- */

export interface CopyRowActionProps {
  detailsTitle: string;
  renderDetails: (printAction?: React.ReactNode) => React.ReactNode;
  copyText: string;
  copyLabel: string;
  onDownloadPdf?: () => void;
  isDownloadingPdf?: boolean;
  disableDownloadPdf?: boolean;
  onEdit?: () => void;
  editLabel?: string;
  disableEdit?: boolean;
  onVoid?: () => void;
  voidLabel?: string;
  voidDisabled?: boolean;
}

const UNAVAILABLE_ITEM_CLASS =
  "text-muted-foreground hover:bg-muted/40 focus:bg-muted/40 focus:text-muted-foreground focus:**:text-muted-foreground";

export function CopyRowAction({
  detailsTitle,
  copyText,
  copyLabel,
  onDownloadPdf,
  isDownloadingPdf = false,
  disableDownloadPdf = false,
  onEdit,
  editLabel,
  disableEdit = false,
  onVoid,
  voidLabel = "Mark as Void",
  voidDisabled = false,
}: CopyRowActionProps) {
  const handleCopy = useCopyAction(copyText, copyLabel);
  const [printInfoOpen, setPrintInfoOpen] = React.useState(false);

  // Unavailable actions stay clickable (they explain why) but sit below a separator.
  const printItem = onDownloadPdf && (
    <DropdownMenuItem
      key="print"
      onClick={disableDownloadPdf ? () => setPrintInfoOpen(true) : onDownloadPdf}
      disabled={isDownloadingPdf}
      aria-disabled={disableDownloadPdf || undefined}
      className={cn("gap-2 text-xs cursor-pointer", disableDownloadPdf && UNAVAILABLE_ITEM_CLASS)}
    >
      <HugeiconsIcon
        icon={isDownloadingPdf ? Loading03Icon : PrinterIcon}
        className={cn(
          "size-3.5 shrink-0",
          disableDownloadPdf ? "text-muted-foreground" : "text-primary",
          isDownloadingPdf && "animate-spin",
        )}
      />
      <span>Print PDF</span>
    </DropdownMenuItem>
  );
  const editItem = onEdit && (
    <DropdownMenuItem
      key="edit"
      onClick={onEdit}
      aria-disabled={disableEdit || undefined}
      className={cn("gap-2 text-xs cursor-pointer", disableEdit && UNAVAILABLE_ITEM_CLASS)}
    >
      <HugeiconsIcon icon={Edit01Icon} className="size-3.5 text-muted-foreground" />
      <span>{editLabel ?? "Edit"}</span>
    </DropdownMenuItem>
  );
  const voidItem = onVoid && (
    <DropdownMenuItem
      key="void"
      onClick={onVoid}
      aria-disabled={voidDisabled || undefined}
      className={cn(
        "gap-2 text-xs cursor-pointer",
        voidDisabled
          ? UNAVAILABLE_ITEM_CLASS
          : "text-destructive focus:bg-destructive/10 focus:text-destructive",
      )}
    >
      <HugeiconsIcon icon={CircleMinusIcon} className="size-3.5" />
      <span>{voidLabel}</span>
    </DropdownMenuItem>
  );

  const items = [
    { node: printItem, unavailable: disableDownloadPdf },
    { node: editItem, unavailable: disableEdit },
    { node: voidItem, unavailable: voidDisabled },
  ].filter((item) => Boolean(item.node));
  const availableItems = items.filter((item) => !item.unavailable).map((item) => item.node);
  const unavailableItems = items.filter((item) => item.unavailable).map((item) => item.node);

  return (
    <div className="flex items-center justify-end">
      <DropdownMenu>
        <ActionsTrigger />
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-xs">Actions</DropdownMenuLabel>
            <DropdownMenuItem onClick={handleCopy} className="gap-2 text-xs cursor-pointer">
              <HugeiconsIcon icon={Copy01Icon} className="size-3.5 text-muted-foreground" />
              <span>{copyLabel}</span>
            </DropdownMenuItem>
            {availableItems}
          </DropdownMenuGroup>
          {unavailableItems.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-2xs font-normal text-muted-foreground">
                  Not available
                </DropdownMenuLabel>
                {unavailableItems}
              </DropdownMenuGroup>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={printInfoOpen} onOpenChange={setPrintInfoOpen}>
        <DialogContent className="sm:max-w-md pb-3">
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <DialogIconBadge icon={PrinterIcon} />
              <DialogTitle>Printing Unavailable</DialogTitle>
            </div>
            <DialogDescription className="text-xs leading-relaxed">
              {detailsTitle} is marked as void. Slips can only be printed for records that are not
              void.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setPrintInfoOpen(false)}
              className="h-8 gap-1.5 text-xs"
            >
              <HugeiconsIcon icon={Tick02Icon} className="size-3.5" data-icon="inline-start" />
              <span>Understood</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Editable Row Actions (Centers)                                             */
/* -------------------------------------------------------------------------- */

export interface EditableRowActionsProps {
  detailsTitle: string;
  renderDetails: (printAction?: React.ReactNode) => React.ReactNode;
  copyText: string;
  copyLabel: string;
  onEdit?: () => void;
  editLabel?: string;
}

export function EditableRowActions({
  copyText,
  copyLabel,
  onEdit,
  editLabel,
}: EditableRowActionsProps) {
  const handleCopy = useCopyAction(copyText, copyLabel);

  return (
    <div className="flex items-center justify-end">
      <DropdownMenu>
        <ActionsTrigger />
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-xs">Actions</DropdownMenuLabel>
            <DropdownMenuItem onClick={handleCopy} className="gap-2 text-xs cursor-pointer">
              <HugeiconsIcon icon={Copy01Icon} className="size-3.5 text-muted-foreground" />
              <span>{copyLabel}</span>
            </DropdownMenuItem>
            {onEdit && (
              <DropdownMenuItem onClick={onEdit} className="gap-2 text-xs cursor-pointer">
                <HugeiconsIcon icon={Edit01Icon} className="size-3.5 text-muted-foreground" />
                <span>{editLabel ?? "Edit"}</span>
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Full Row Actions (Users)                                                   */
/* -------------------------------------------------------------------------- */

export interface FullRowActionsProps {
  detailsTitle: string;
  renderDetails: (printAction?: React.ReactNode) => React.ReactNode;
  copyText: string;
  copyLabel: string;
  onEdit?: () => void;
  editLabel: string;
  onDelete?: () => void;
  deleteLabel: string;
}

export function FullRowActions({
  copyText,
  copyLabel,
  onEdit,
  editLabel,
  onDelete,
  deleteLabel,
}: FullRowActionsProps) {
  const handleCopy = useCopyAction(copyText, copyLabel);

  return (
    <div className="flex items-center justify-end">
      <DropdownMenu>
        <ActionsTrigger />
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-xs">Actions</DropdownMenuLabel>
            <DropdownMenuItem onClick={handleCopy} className="gap-2 text-xs cursor-pointer">
              <HugeiconsIcon icon={Copy01Icon} className="size-3.5 text-muted-foreground" />
              <span>{copyLabel}</span>
            </DropdownMenuItem>
            {onEdit && (
              <DropdownMenuItem onClick={onEdit} className="gap-2 text-xs cursor-pointer">
                <HugeiconsIcon icon={Edit01Icon} className="size-3.5 text-muted-foreground" />
                <span>{editLabel}</span>
              </DropdownMenuItem>
            )}
            {onDelete && (
              <DropdownMenuItem
                onClick={onDelete}
                className="gap-2 text-xs text-destructive focus:text-destructive cursor-pointer"
              >
                <HugeiconsIcon icon={Delete02Icon} className="size-3.5" />
                <span>{deleteLabel}</span>
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
