"use client";

import { Edit01Icon } from "@hugeicons/core-free-icons";
import { RowActionsMenu } from "./actions-menu";

export interface EditableRowActionsProps {
  title: string;
  copyText: string;
  copyLabel: string;
  onEdit?: () => void;
  editLabel?: string;
}

export function EditableRowActions({
  title,
  copyText,
  copyLabel,
  onEdit,
  editLabel = "Edit",
}: EditableRowActionsProps) {
  return (
    <RowActionsMenu
      copyText={copyText}
      title={title}
      copyLabel={copyLabel}
      actions={[onEdit && { key: "edit", icon: Edit01Icon, label: editLabel, onClick: onEdit }]}
    />
  );
}
