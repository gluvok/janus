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
  TransactionHistoryIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons";

function useCopyAction(text: string, label: string) {
  return async () => {
    try {
      // Undefined outside a secure context (e.g. plain http on a LAN address).
      await navigator.clipboard.writeText(text);
    } catch {
      toast.add({
        type: "error",
        title: "Couldn't Copy",
        description: `${label} could not be copied. Copy it by hand instead.`,
      });
      return;
    }
    toast.add({
      type: "success",
      title: "Copied to Clipboard",
      description: `${label} copied.`,
    });
  };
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

interface RowActionsMenuProps {
  copyText: string;
  copyLabel: string;
  contentClassName?: string;
  children?: React.ReactNode;
  unavailableItems?: React.ReactNode[];
}

function RowActionsMenu({
  copyText,
  copyLabel,
  contentClassName = "w-44",
  children,
  unavailableItems,
}: RowActionsMenuProps) {
  const handleCopy = useCopyAction(copyText, copyLabel);

  return (
    <div className="flex items-center justify-end">
      <DropdownMenu>
        <ActionsTrigger />
        <DropdownMenuContent align="end" className={contentClassName}>
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-xs">Actions</DropdownMenuLabel>
            <DropdownMenuItem onClick={handleCopy} className="gap-2 text-xs cursor-pointer">
              <HugeiconsIcon icon={Copy01Icon} className="size-3.5 text-muted-foreground" />
              <span>{copyLabel}</span>
            </DropdownMenuItem>
            {children}
          </DropdownMenuGroup>
          {unavailableItems && unavailableItems.length > 0 && (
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
    </div>
  );
}

export interface RowDetailsButtonProps {
  /** Short record name, e.g. "Weighment #26". */
  title: string;
  /** Narrow dialog for records with only a few facts, e.g. a center or a user. */
  compact?: boolean;
  /** Icon for the kind of record, shown beside the title. */
  icon?: React.ComponentProps<typeof HugeiconsIcon>["icon"];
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
export function RowDetailsButton(props: RowDetailsButtonProps) {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Button
        variant="ghost"
        size="icon-xs"
        onClick={() => setOpen(true)}
        className="size-7 text-muted-foreground hover:text-foreground"
        title="View details"
      >
        <HugeiconsIcon icon={ViewIcon} className="size-3.5" />
        <span className="sr-only">View details</span>
      </Button>
      <RowDetailsDialog open={open} onOpenChange={setOpen} {...props} />
    </>
  );
}

/**
 * A cell value that opens a read-only details dialog on click, e.g. an ID. `pill` is for Entry
 * and Weighment references; every other ID is `plain` text.
 */
export function DetailsCellButton({
  variant = "plain",
  children,
  ...props
}: RowDetailsButtonProps & { variant?: "plain" | "pill"; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`View ${props.title}`}
        className={cn(
          "cursor-pointer font-mono outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
          variant === "pill"
            ? "inline-flex h-5 items-center rounded-full border border-border px-2 text-2xs hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
            : "rounded-sm text-xs underline-offset-2 hover:text-primary hover:underline",
        )}
      >
        {children}
      </button>
      <RowDetailsDialog open={open} onOpenChange={setOpen} {...props} />
    </>
  );
}

/** Read-only details dialog for a record, opened by `RowDetailsButton` or controlled directly. */
export function RowDetailsDialog({
  open,
  onOpenChange,
  title,
  icon,
  compact = false,
  renderDetails,
  onPrint,
  isPrinting = false,
  printUnavailable = false,
}: RowDetailsButtonProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [showPrintNote, setShowPrintNote] = React.useState(false);
  const [wasOpen, setWasOpen] = React.useState(open);
  const titleRef = React.useRef<HTMLHeadingElement>(null);

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setShowPrintNote(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn("gap-3", compact ? "sm:max-w-md" : "sm:max-w-xl")}
        initialFocus={titleRef}
      >
        <DialogHeader>
          <DialogTitle
            ref={titleRef}
            tabIndex={-1}
            className="flex items-center gap-1.5 pr-8 text-xs font-medium text-muted-foreground outline-none"
          >
            {icon && <HugeiconsIcon icon={icon} className="size-3.5 shrink-0" />}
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
  );
}

export interface CopyRowActionProps {
  detailsTitle: string;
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
  onViewChangelog?: () => void;
}

/** Explains why a row action is unavailable; opened from its item in the "Not available" group. */
export function UnavailableActionDialog({
  open,
  onOpenChange,
  icon,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icon: React.ComponentProps<typeof HugeiconsIcon>["icon"];
  title: string;
  description: React.ReactNode;
  /** Shown under the description, e.g. a list of the records it applies to. */
  children?: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={icon} />
            <DialogTitle>{title}</DialogTitle>
          </div>
          <DialogDescription className="text-xs leading-relaxed">{description}</DialogDescription>
        </DialogHeader>
        {children}
        <DialogFooter className="pt-2">
          <Button
            type="button"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-8 gap-1.5 text-xs"
          >
            <HugeiconsIcon icon={Tick02Icon} className="size-3.5" data-icon="inline-start" />
            <span>Understood</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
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
  onViewChangelog,
}: CopyRowActionProps) {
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

  const changelogItem = onViewChangelog && (
    <DropdownMenuItem
      key="changelog"
      onClick={onViewChangelog}
      className="gap-2 text-xs cursor-pointer"
    >
      <HugeiconsIcon icon={TransactionHistoryIcon} className="size-3.5 text-muted-foreground" />
      <span>View Changelog</span>
    </DropdownMenuItem>
  );

  const items = [
    { node: printItem, unavailable: disableDownloadPdf },
    { node: changelogItem, unavailable: false },
    { node: editItem, unavailable: disableEdit },
    { node: voidItem, unavailable: voidDisabled },
  ].filter((item) => Boolean(item.node));
  const availableItems = items.filter((item) => !item.unavailable).map((item) => item.node);
  const unavailableItems = items.filter((item) => item.unavailable).map((item) => item.node);

  return (
    <>
      <RowActionsMenu
        copyText={copyText}
        copyLabel={copyLabel}
        contentClassName="w-48"
        unavailableItems={unavailableItems}
      >
        {availableItems}
      </RowActionsMenu>

      <UnavailableActionDialog
        open={printInfoOpen}
        onOpenChange={setPrintInfoOpen}
        icon={PrinterIcon}
        title="Printing Unavailable"
        description={`${detailsTitle} is marked as void. Slips can only be printed for records that are not void.`}
      />
    </>
  );
}

export interface EditableRowActionsProps {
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
  return (
    <RowActionsMenu copyText={copyText} copyLabel={copyLabel}>
      {onEdit && (
        <DropdownMenuItem onClick={onEdit} className="gap-2 text-xs cursor-pointer">
          <HugeiconsIcon icon={Edit01Icon} className="size-3.5 text-muted-foreground" />
          <span>{editLabel ?? "Edit"}</span>
        </DropdownMenuItem>
      )}
    </RowActionsMenu>
  );
}

export interface FullRowActionsProps {
  copyText: string;
  copyLabel: string;
  onEdit?: () => void;
  editLabel: string;
  onDelete?: () => void;
  deleteLabel: string;
  /** Why the record can't be deleted: Delete moves to "Not available" and explains this. */
  deleteUnavailableReason?: string | null;
}

export function FullRowActions({
  copyText,
  copyLabel,
  onEdit,
  editLabel,
  onDelete,
  deleteLabel,
  deleteUnavailableReason,
}: FullRowActionsProps) {
  const [deleteInfoOpen, setDeleteInfoOpen] = React.useState(false);

  const unavailableDeleteItem = deleteUnavailableReason && (
    <DropdownMenuItem
      key="delete"
      onClick={() => setDeleteInfoOpen(true)}
      aria-disabled
      className={cn("gap-2 text-xs cursor-pointer", UNAVAILABLE_ITEM_CLASS)}
    >
      <HugeiconsIcon icon={Delete02Icon} className="size-3.5" />
      <span>{deleteLabel}</span>
    </DropdownMenuItem>
  );

  return (
    <>
      <RowActionsMenu
        copyText={copyText}
        copyLabel={copyLabel}
        unavailableItems={unavailableDeleteItem ? [unavailableDeleteItem] : undefined}
      >
        {onEdit && (
          <DropdownMenuItem onClick={onEdit} className="gap-2 text-xs cursor-pointer">
            <HugeiconsIcon icon={Edit01Icon} className="size-3.5 text-muted-foreground" />
            <span>{editLabel}</span>
          </DropdownMenuItem>
        )}
        {onDelete && !deleteUnavailableReason && (
          <DropdownMenuItem
            onClick={onDelete}
            className="gap-2 text-xs text-destructive focus:text-destructive cursor-pointer"
          >
            <HugeiconsIcon icon={Delete02Icon} className="size-3.5" />
            <span>{deleteLabel}</span>
          </DropdownMenuItem>
        )}
      </RowActionsMenu>

      {deleteUnavailableReason && (
        <UnavailableActionDialog
          open={deleteInfoOpen}
          onOpenChange={setDeleteInfoOpen}
          icon={Delete02Icon}
          title="Deletion Unavailable"
          description={deleteUnavailableReason}
        />
      )}
    </>
  );
}
