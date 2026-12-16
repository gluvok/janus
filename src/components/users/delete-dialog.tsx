import { useMutation } from "@tanstack/react-query";
import { fetch } from "void/client";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { toast } from "@/components/ui/toast";
import { ConfirmActionDialog } from "@/components/dialogs/confirm-action-dialog";
import { type User, type UserRow } from "@/schemas/users";
import { useUpdateFilterOptions } from "@/hooks/use-filter-options";

/**
 * DELETE /api/users with the given ids, then drops them from the cached user filter list. A
 * failure (the server's 403, 404 or foreign-key 409 text) is left for the dialog to show.
 */
function useDeleteUsers() {
  const userOptions = useUpdateFilterOptions("users");
  // Through a mutation, so a 401 reaches the cache's session-expired handler.
  const mutation = useMutation({
    mutationFn: (ids: string[]) =>
      fetch("/api/users", { method: "DELETE", body: { ids }, retry: 0 }),
  });
  return async (ids: string[]) => {
    await mutation.mutateAsync(ids);
    userOptions.remove(ids);
  };
}

interface SingleUserDeleteDialogProps {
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
  const deleteUsers = useDeleteUsers();
  if (!user) return null;

  const handleConfirm = async () => {
    await deleteUsers([user.id]);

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
      description={`Are you sure you want to delete "${user.name}" (@${user.username})?`}
      icon={Delete02Icon}
      confirmLabel="Delete User"
      errorTitle="Deletion Safeguard Active"
      errorToastTitle="Deletion blocked"
      errorFallback="Failed to delete record."
      onConfirm={handleConfirm}
    >
      <div className="rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
        This permanently removes the account and signs it out everywhere.
      </div>
    </ConfirmActionDialog>
  );
}

/** A selected user that can't be deleted, with the reason shown to the admin. */
export interface BlockedUser {
  user: UserRow;
  reason: string;
}

/** Each selected user that can't be deleted, and why. */
export function BlockedUsersList({ blocked }: { blocked: BlockedUser[] }) {
  return (
    <ul className="flex max-h-48 flex-col gap-1.5 overflow-y-auto rounded-md border border-border bg-muted/30 p-3 text-xs">
      {blocked.map(({ user, reason }) => (
        <li key={user.id} className="flex flex-col gap-0.5">
          <span className="font-mono text-2xs font-medium text-foreground">@{user.username}</span>
          <span className="text-muted-foreground">{reason}</span>
        </li>
      ))}
    </ul>
  );
}

interface BatchUsersDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  users: User[];
  /** Selected users left out of the delete, listed so the admin knows why. */
  blocked: BlockedUser[];
  onSuccess: () => void;
}

export function BatchUsersDeleteDialog({
  open,
  onOpenChange,
  users,
  blocked,
  onSuccess,
}: BatchUsersDeleteDialogProps) {
  const deleteUsers = useDeleteUsers();
  if (users.length === 0) return null;

  const count = users.length;

  const handleConfirm = async () => {
    await deleteUsers(users.map((u) => u.id));

    toast.add({
      type: "success",
      title: "Users deleted",
      description: `Successfully deleted ${count} ${count === 1 ? "account" : "accounts"}.`,
    });

    onSuccess();
  };

  return (
    <ConfirmActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Delete ${count} ${count === 1 ? "User" : "Users"}`}
      description={`Are you sure you want to delete ${count === 1 ? "this user" : `these ${count} users`}? This permanently removes the accounts and signs them out everywhere.`}
      icon={Delete02Icon}
      confirmLabel={`Delete ${count} ${count === 1 ? "User" : "Users"}`}
      errorTitle="Deletion Safeguard Active"
      errorToastTitle="Deletion blocked"
      errorFallback="Failed to delete record."
      onConfirm={handleConfirm}
    >
      <div className="rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground flex flex-col gap-1.5">
        <span className="font-medium text-foreground">Will be deleted:</span>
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
      {blocked.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-foreground">
            Can&apos;t be deleted ({blocked.length}), left out:
          </span>
          <BlockedUsersList blocked={blocked} />
        </div>
      )}
    </ConfirmActionDialog>
  );
}
