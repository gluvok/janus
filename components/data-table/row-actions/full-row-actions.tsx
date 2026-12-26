"use client";

import * as React from "react";
import { Delete02Icon, Edit01Icon } from "@hugeicons/core-free-icons";
import { UnavailableActionDialog } from "@/components/dialogs/unavailable-action-dialog";
import { RowActionsMenu } from "./actions-menu";

export interface FullRowActionsProps {
  title: string;
  copyText: string;
  copyLabel: string;
  onEdit?: () => void;
  editLabel?: string;
  onDelete?: () => void;
  deleteLabel?: string;
  /** Why the record can't be deleted: Delete moves to "Not available" and explains this. */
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
  const [deleteInfoOpen, setDeleteInfoOpen] = React.useState(false);

  return (
    <>
      <RowActionsMenu
        copyText={copyText}
        title={title}
        copyLabel={copyLabel}
        actions={[
          onEdit && { key: "edit", icon: Edit01Icon, label: editLabel, onClick: onEdit },
          deleteUnavailableReason
            ? {
                key: "delete",
                icon: Delete02Icon,
                label: deleteLabel,
                onClick: () => setDeleteInfoOpen(true),
                unavailable: true,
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
