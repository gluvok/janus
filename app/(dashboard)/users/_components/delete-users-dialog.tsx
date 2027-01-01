"use client";

import { useId } from "react";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { ConfirmActionDialog } from "@/components/dialogs/confirm-action-dialog";
import { UnavailableActionDialog } from "@/components/dialogs/unavailable-action-dialog";
import { toast } from "@/components/ui/toast";
import { useUpdateFilterOptions } from "@/hooks/use-filter-options";
import { countOf } from "@/lib/count-of";
import { http } from "@/lib/http";
import type { UserRow } from "@/lib/schemas/users";
import { formatNumber } from "@/lib/utils";
import { BlockedUsersList, type BlockedUser } from "./blocked-users-list";

/**
 * One user deleted from its row, or a selection split into the users that can be deleted and
 * those that can’t, with why.
 */
export type DeleteTarget =
  | { kind: "single"; user: UserRow }
  | { kind: "selection"; users: UserRow[]; blocked: BlockedUser[] };

export function DeleteUsersDialog({
  open,
  onOpenChange,
  target,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: DeleteTarget;
  onSuccess: () => void;
}) {
  const userOptions = useUpdateFilterOptions("users");
  const selectedLabelId = useId();

  if (target.kind === "selection" && target.users.length === 0) {
    return (
      <UnavailableActionDialog
        open={open}
        onOpenChange={onOpenChange}
        icon={Delete02Icon}
        title="Deletion Unavailable"
        description={
          target.blocked.length === 1
            ? "The selected account can’t be deleted."
            : "None of the selected accounts can be deleted."
        }
      >
        <BlockedUsersList blocked={target.blocked} />
      </UnavailableActionDialog>
    );
  }

  const users = target.kind === "single" ? [target.user] : target.users;
  const count = users.length;
  const label = target.kind === "single" ? "Delete User" : `Delete ${countOf(count, "User")}`;

  const handleConfirm = async () => {
    const ids = users.map((u) => u.id);
    await http.delete("/api/users", { data: { ids } });
    userOptions.remove(ids);
    toast.add(
      target.kind === "single"
        ? {
            type: "success",
            title: "User Deleted",
            description: `Deleted account “${target.user.username}”.`,
          }
        : {
            type: "success",
            title: count === 1 ? "User Deleted" : "Users Deleted",
            description: `Deleted ${countOf(count, "account")}.`,
          },
    );
    onSuccess();
  };

  return (
    <ConfirmActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={label}
      description={
        target.kind === "single"
          ? `Delete “${target.user.name}” (@${target.user.username})?`
          : `Delete ${count === 1 ? "this user" : `these ${formatNumber(count)} users`}? This permanently removes the ${count === 1 ? "account and signs it" : "accounts and signs them"} out everywhere.`
      }
      icon={Delete02Icon}
      confirmLabel={label}
      confirmBusyLabel="Deleting…"
      errorTitle="Couldn’t Delete"
      errorToastTitle={count === 1 ? "Couldn’t Delete User" : "Couldn’t Delete Users"}
      errorFallback={`Couldn’t delete ${count === 1 ? "this account" : "these accounts"}. Try again in a moment.`}
      onConfirm={handleConfirm}
    >
      {target.kind === "single" ? (
        <div className="rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
          This permanently removes the account and signs it out everywhere.
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1.5 rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            <span id={selectedLabelId} className="font-medium text-foreground">
              Selected for deletion:
            </span>
            <div
              role="group"
              aria-labelledby={selectedLabelId}
              tabIndex={0}
              className="flex max-h-48 flex-wrap gap-1 overflow-y-auto overscroll-contain rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {users.map((u) => (
                <span
                  key={u.id}
                  translate="no"
                  className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-2xs text-foreground"
                >
                  @{u.username}
                </span>
              ))}
            </div>
          </div>
          {target.blocked.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-foreground tabular-nums">
                Can’t be deleted ({formatNumber(target.blocked.length)}), left out:
              </span>
              <BlockedUsersList blocked={target.blocked} />
            </div>
          ) : null}
        </>
      )}
    </ConfirmActionDialog>
  );
}
