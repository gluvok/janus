"use client";

import { RowActionsMenu } from "./actions-menu";
import { EditMenuItem } from "./menu-items";

export interface EditableRowActionsProps {
  copyText: string;
  copyLabel: string;
  onEdit?: () => void;
  editLabel?: string;
}

export function EditableRowActions({
  copyText,
  copyLabel,
  onEdit,
  editLabel,
}: EditableRowActionsProps) {
  return (
    <RowActionsMenu copyText={copyText} copyLabel={copyLabel}>
      {onEdit && <EditMenuItem onClick={onEdit} label={editLabel} />}
    </RowActionsMenu>
  );
}
