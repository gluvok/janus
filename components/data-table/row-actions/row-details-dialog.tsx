"use client";

import * as React from "react";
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
import { DownloadPdfButton } from "./download-pdf-button";
import { voidDownloadReason } from "./void-download-reason";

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

/** Mounted while the dialog is on screen, so it stays through the exit animation. */
function RowDetailsBody({
  title,
  renderDetails,
  onDownload,
  isDownloading = false,
  downloadUnavailable = false,
}: Omit<RowDetailsButtonProps, "icon" | "compact">) {
  const noteId = React.useId();
  const showNote = Boolean(onDownload) && downloadUnavailable;

  return (
    <>
      {showNote ? (
        <p
          id={noteId}
          className="rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground"
        >
          {voidDownloadReason(title)}
        </p>
      ) : null}
      {renderDetails(
        onDownload ? (
          <DownloadPdfButton
            onClick={onDownload}
            isDownloading={isDownloading}
            unavailableNoteId={showNote ? noteId : undefined}
          />
        ) : undefined,
      )}
    </>
  );
}

/** Read-only details dialog for a record. */
export function RowDetailsDialog({
  open,
  onOpenChange,
  title,
  icon,
  compact = false,
  ...bodyProps
}: RowDetailsButtonProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const titleRef = React.useRef<HTMLHeadingElement>(null);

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
            className="flex items-center gap-1.5 pr-8 text-xs font-medium text-muted-foreground outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
          >
            {icon ? (
              <HugeiconsIcon icon={icon} className="size-3.5 shrink-0" aria-hidden="true" />
            ) : null}
            {title}
          </DialogTitle>
          <DialogDescription className="sr-only">Details for {title}.</DialogDescription>
        </DialogHeader>
        <RowDetailsBody title={title} {...bodyProps} />
      </DialogContent>
    </Dialog>
  );
}
