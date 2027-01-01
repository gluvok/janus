"use client";

import { Delete02Icon } from "@hugeicons/core-free-icons";
import { ConfirmActionDialog } from "@/components/dialogs/confirm-action-dialog";
import { toast } from "@/components/ui/toast";
import { useUpdateFilterOptions } from "@/hooks/use-filter-options";
import { http } from "@/lib/http";
import type { User } from "@/lib/schemas/users";

export function DeleteUserDialog({
  open,
  onOpenChange,
  user,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: User;
  onSuccess: () => void;
}) {
  const userOptions = useUpdateFilterOptions("users");

  const handleConfirm = async () => {
    await http.delete("/api/users", { data: { id: user.id } });
    userOptions.remove(user.id);
    toast.add({
      type: "success",
      title: "User Deleted",
      description: `Deleted account “${user.username}”.`,
    });
    onSuccess();
  };

  return (
    <ConfirmActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Delete User"
      description={`Delete “${user.name}” (@${user.username})?`}
      icon={Delete02Icon}
      confirmLabel="Delete User"
      errorTitle="Couldn’t Delete"
      errorToastTitle="Couldn’t Delete User"
      errorFallback="Couldn’t delete this account. Try again in a moment."
      onConfirm={handleConfirm}
    >
      <div className="rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
        This permanently removes the account and signs it out everywhere.
      </div>
    </ConfirmActionDialog>
  );
}
