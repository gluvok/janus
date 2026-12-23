"use client";

import * as React from "react";
import {
  CircleMinusIcon,
  Download01Icon,
  Edit01Icon,
  TransactionHistoryIcon,
} from "@hugeicons/core-free-icons";
import { UnavailableActionDialog } from "@/components/dialogs/unavailable-action-dialog";
import { RowActionsMenu } from "./actions-menu";
import { voidDownloadReason } from "./void-download-reason";

export interface RecordRowActionsProps {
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
  voidDisabled?: boolean;
  onViewChanges?: () => void;
}

/** The actions menu of an entry or weighment: copy, download, changes, edit and void. */
export function RecordRowActions({
  detailsTitle,
  copyText,
  copyLabel,
  onDownloadPdf,
  isDownloadingPdf = false,
  disableDownloadPdf = false,
  onEdit,
  editLabel = "Edit",
  disableEdit = false,
  onVoid,
  voidDisabled = false,
  onViewChanges,
}: RecordRowActionsProps) {
  const [downloadInfoOpen, setDownloadInfoOpen] = React.useState(false);

  return (
    <>
      <RowActionsMenu
        title={detailsTitle}
        copyText={copyText}
        copyLabel={copyLabel}
        contentClassName="w-48"
        actions={[
          onDownloadPdf && {
            key: "download",
            icon: Download01Icon,
            label: "Download PDF",
            onClick: disableDownloadPdf ? () => setDownloadInfoOpen(true) : onDownloadPdf,
            unavailable: disableDownloadPdf,
            tone: "primary",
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
            label: editLabel,
            onClick: onEdit,
            unavailable: disableEdit,
          },
          onVoid && {
            key: "void",
            icon: CircleMinusIcon,
            label: "Mark as Void",
            onClick: onVoid,
            unavailable: voidDisabled,
            tone: "destructive",
          },
        ]}
      />

      {disableDownloadPdf && (
        <UnavailableActionDialog
          open={downloadInfoOpen}
          onOpenChange={setDownloadInfoOpen}
          icon={Download01Icon}
          title="Download Unavailable"
          description={voidDownloadReason(detailsTitle)}
        />
      )}
    </>
  );
}
