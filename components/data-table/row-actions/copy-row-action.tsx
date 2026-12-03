"use client";

import * as React from "react";
import { PrinterIcon } from "@hugeicons/core-free-icons";
import { UnavailableActionDialog } from "@/components/dialogs/unavailable-action-dialog";
import { RowActionsMenu } from "./actions-menu";
import { ChangelogMenuItem, EditMenuItem, PrintMenuItem, VoidMenuItem } from "./menu-items";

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
    <PrintMenuItem
      key="print"
      onClick={disableDownloadPdf ? () => setPrintInfoOpen(true) : onDownloadPdf}
      isPrinting={isDownloadingPdf}
      unavailable={disableDownloadPdf}
    />
  );
  const editItem = onEdit && (
    <EditMenuItem key="edit" onClick={onEdit} label={editLabel} unavailable={disableEdit} />
  );
  const voidItem = onVoid && (
    <VoidMenuItem key="void" onClick={onVoid} label={voidLabel} unavailable={voidDisabled} />
  );
  const changelogItem = onViewChangelog && (
    <ChangelogMenuItem key="changelog" onClick={onViewChangelog} />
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
