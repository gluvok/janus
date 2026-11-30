"use client";

import axios from "axios";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { toast } from "@/components/ui/toast";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { type User } from "./types";

/* -------------------------------------------------------------------------- */
/* Single User Deletion Dialog                                               */
/* -------------------------------------------------------------------------- */

export interface SingleUserDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: User | null;
  onSuccess: () => void;
}

export function SingleUserDeleteDialog({
  open,
  onOpenChange,
  user,
  onSuccess,
}: SingleUserDeleteDialogProps) {
  if (!user) return null;

  const handleConfirm = async () => {
    await axios.delete("/api/users", { data: { ids: [user.id] } });

    toast.add({
      type: "success",
      title: "User deleted",
      description: `Account "${user.username}" has been removed.`,
    });

    onSuccess();
  };

  return (
    <ConfirmActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Delete User"
      description={`Are you sure you want to delete "${user.name}" (@${user.username})? Accounts with linked operational history cannot be deleted.`}
      icon={Delete02Icon}
      confirmLabel="Delete User"
      errorTitle="Deletion Safeguard Active"
      errorToastTitle="Deletion blocked"
      errorFallback="Failed to delete record."
      onConfirm={handleConfirm}
    >
      <div className="rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
        Accounts cannot be deleted if referenced by existing scale entries.
      </div>
    </ConfirmActionDialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Batch Users Deletion Dialog                                               */
/* -------------------------------------------------------------------------- */

export interface BatchUsersDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  users: User[];
  onSuccess: () => void;
}

export function BatchUsersDeleteDialog({
  open,
  onOpenChange,
  users,
  onSuccess,
}: BatchUsersDeleteDialogProps) {
  if (users.length === 0) return null;

  const count = users.length;

  const handleConfirm = async () => {
    const payload = { ids: users.map((u) => u.id) };
    await axios.delete("/api/users", { data: payload });

    toast.add({
      type: "success",
      title: "Users deleted",
      description: `Successfully deleted ${count} accounts.`,
    });

    onSuccess();
  };

  return (
    <ConfirmActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Delete ${count} Users`}
      description={`Are you sure you want to delete these ${count} users? Accounts with linked operational history cannot be deleted.`}
      icon={Delete02Icon}
      confirmLabel={`Delete ${count} Users`}
      errorTitle="Deletion Safeguard Active"
      errorToastTitle="Deletion blocked"
      errorFallback="Failed to delete record."
      onConfirm={handleConfirm}
    >
      <div className="rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground flex flex-col gap-1.5">
        <span className="font-medium text-foreground">Targeted accounts:</span>
        <div className="flex flex-wrap gap-1">
          {users.map((u) => (
            <span
              key={u.id}
              className="rounded bg-background px-1.5 py-0.5 font-mono text-2xs text-foreground border border-border"
            >
              @{u.username}
            </span>
          ))}
        </div>
      </div>
    </ConfirmActionDialog>
  );
}
