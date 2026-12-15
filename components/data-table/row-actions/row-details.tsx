"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { AppIcon } from "@/lib/icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { ViewIcon } from "@hugeicons/core-free-icons";
import { DownloadPdfButton } from "./download-pdf-button";

export interface RowDetailsButtonProps {
  /** Short record name, e.g. "Weighment #26". */
  title: string;
  /** Narrow dialog for records with only a few facts, e.g. a center or a user. */
  compact?: boolean;
  /** Icon for the kind of record, shown beside the title. */
  icon?: AppIcon;
  /**
   * Renders the record's details view; only called while the dialog is open. Receives the
   * Download PDF button (when downloading applies) to place beside the record's headline.
   */
  renderDetails: (downloadAction?: React.ReactNode) => React.ReactNode;
  /** When set, a Download PDF button is passed to `renderDetails`. */
  onDownload?: () => void;
  isDownloading?: boolean;
  /** Downloading the slip is not allowed for this record (e.g. it is void). */
  downloadUnavailable?: boolean;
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
  onDownload,
  isDownloading = false,
  downloadUnavailable = false,
}: RowDetailsButtonProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [showDownloadNote, setShowDownloadNote] = React.useState(false);
  const [wasOpen, setWasOpen] = React.useState(open);
  const titleRef = React.useRef<HTMLHeadingElement>(null);

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setShowDownloadNote(false);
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
        {showDownloadNote && (
          <p className="rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-2xs text-muted-foreground">
            {title} is marked as void, so its slip can&apos;t be downloaded.
          </p>
        )}
        {open &&
          renderDetails(
            onDownload ? (
              <DownloadPdfButton
                onClick={downloadUnavailable ? () => setShowDownloadNote(true) : onDownload}
                isDownloading={isDownloading}
                unavailable={downloadUnavailable}
              />
            ) : undefined,
          )}
      </DialogContent>
    </Dialog>
  );
}
