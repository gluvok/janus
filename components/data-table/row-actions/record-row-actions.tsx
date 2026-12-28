"use client";

import {
  CircleMinusIcon,
  Download01Icon,
  Edit01Icon,
  TransactionHistoryIcon,
} from "@hugeicons/core-free-icons";
import { RowActionsMenu } from "./actions-menu";
import { voidDownloadReason } from "./void-download-reason";

export interface RecordRowActionsProps {
  detailsTitle: string;
  copyText: string;
  onDownloadPdf?: () => void;
  isDownloadingPdf?: boolean;
  disableDownloadPdf?: boolean;
  onEdit?: () => void;
  disableEdit?: boolean;
  onVoid: () => void;
  voidDisabled?: boolean;
  onViewChanges?: () => void;
}

/** The actions menu of an entry or weighment: copy, download, changes, edit, and void. */
export function RecordRowActions({
  detailsTitle,
  copyText,
  onDownloadPdf,
  isDownloadingPdf = false,
  disableDownloadPdf = false,
  onEdit,
  disableEdit = false,
  onVoid,
  voidDisabled = false,
  onViewChanges,
}: RecordRowActionsProps) {
  return (
    <RowActionsMenu
      title={detailsTitle}
      copyText={copyText}
      copyLabel="Copy Vehicle No."
      contentClassName="w-48"
      unavailableDialog={
        disableDownloadPdf
          ? {
              icon: Download01Icon,
              title: "Download Unavailable",
              description: voidDownloadReason(detailsTitle),
            }
          : undefined
      }
      actions={[
        onDownloadPdf && {
          key: "download",
          icon: Download01Icon,
          label: "Download PDF",
          onClick: disableDownloadPdf ? undefined : onDownloadPdf,
          tone: disableDownloadPdf ? "unavailable" : "primary",
          busy: isDownloadingPdf,
        },
        onViewChanges && {
          key: "changes",
          icon: TransactionHistoryIcon,
          label: "View Changes",
          onClick: onViewChanges,
        },
        onEdit && {
          key: "edit",
          icon: Edit01Icon,
          label: "Correct Plate",
          onClick: onEdit,
          tone: disableEdit ? "unavailable" : "default",
        },
        {
          key: "void",
          icon: CircleMinusIcon,
          label: "Mark as Void",
          onClick: onVoid,
          tone: voidDisabled ? "unavailable" : "destructive",
        },
      ]}
    />
  );
}
