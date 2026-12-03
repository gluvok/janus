"use client";

import * as React from "react";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { UnavailableActionDialog } from "@/components/dialogs/unavailable-action-dialog";
import { RowActionsMenu } from "./actions-menu";
import { DeleteMenuItem, EditMenuItem } from "./menu-items";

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
    <DeleteMenuItem
      key="delete"
      onClick={() => setDeleteInfoOpen(true)}
      label={deleteLabel}
      unavailable
    />
  );

  return (
    <>
      <RowActionsMenu
        copyText={copyText}
        copyLabel={copyLabel}
        unavailableItems={unavailableDeleteItem ? [unavailableDeleteItem] : undefined}
      >
        {onEdit && <EditMenuItem onClick={onEdit} label={editLabel} />}
        {onDelete && !deleteUnavailableReason && (
          <DeleteMenuItem onClick={onDelete} label={deleteLabel} />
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
