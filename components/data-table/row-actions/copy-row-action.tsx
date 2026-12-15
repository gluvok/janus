"use client";

import * as React from "react";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { UnavailableActionDialog } from "@/components/dialogs/unavailable-action-dialog";
import { RowActionsMenu } from "./actions-menu";
import { ChangesMenuItem, EditMenuItem, DownloadPdfMenuItem, VoidMenuItem } from "./menu-items";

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
  onViewChanges?: () => void;
}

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
  onViewChanges,
}: CopyRowActionProps) {
  const [downloadInfoOpen, setDownloadInfoOpen] = React.useState(false);

  // Unavailable actions stay clickable (they explain why) but sit below a separator.
  const downloadItem = onDownloadPdf && (
    <DownloadPdfMenuItem
      key="download"
      onClick={disableDownloadPdf ? () => setDownloadInfoOpen(true) : onDownloadPdf}
      isDownloading={isDownloadingPdf}
      unavailable={disableDownloadPdf}
    />
  );
  const editItem = onEdit && (
    <EditMenuItem key="edit" onClick={onEdit} label={editLabel} unavailable={disableEdit} />
  );
  const voidItem = onVoid && (
    <VoidMenuItem key="void" onClick={onVoid} label={voidLabel} unavailable={voidDisabled} />
  );
  const changesItem = onViewChanges && (
    <ChangesMenuItem key="changes" onClick={onViewChanges} />
  );

  const items = [
    { node: downloadItem, unavailable: disableDownloadPdf },
    { node: changesItem, unavailable: false },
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
        open={downloadInfoOpen}
        onOpenChange={setDownloadInfoOpen}
        icon={Download01Icon}
        title="Download Unavailable"
        description={`${detailsTitle} is marked as void. Slips can only be downloaded for records that are not void.`}
      />
    </>
  );
}
