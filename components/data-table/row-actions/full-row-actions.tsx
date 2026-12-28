"use client";

import { Delete02Icon, Edit01Icon } from "@hugeicons/core-free-icons";
import { RowActionsMenu } from "./actions-menu";

export interface FullRowActionsProps {
  title: string;
  copyText: string;
  copyLabel: string;
  onEdit?: () => void;
  editLabel?: string;
  onDelete?: () => void;
  deleteLabel?: string;
  /** Why the record can’t be deleted: Delete moves to “Not Available” and explains this. */
  deleteUnavailableReason?: string | null;
}

export function FullRowActions({
  title,
  copyText,
  copyLabel,
  onEdit,
  editLabel = "Edit",
  onDelete,
  deleteLabel = "Delete",
  deleteUnavailableReason,
}: FullRowActionsProps) {
  return (
    <RowActionsMenu
      copyText={copyText}
      title={title}
      copyLabel={copyLabel}
      unavailableDialog={
        deleteUnavailableReason
          ? {
              icon: Delete02Icon,
              title: "Deletion Unavailable",
              description: deleteUnavailableReason,
            }
          : undefined
      }
      actions={[
        onEdit && { key: "edit", icon: Edit01Icon, label: editLabel, onClick: onEdit },
        deleteUnavailableReason
          ? {
              key: "delete",
              icon: Delete02Icon,
              label: deleteLabel,
              tone: "unavailable",
            }
          : onDelete && {
              key: "delete",
              icon: Delete02Icon,
              label: deleteLabel,
              onClick: onDelete,
              tone: "destructive",
            },
      ]}
    />
  );
}
