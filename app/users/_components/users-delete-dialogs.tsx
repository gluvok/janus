"use client";

import { Delete02Icon } from "@hugeicons/core-free-icons";
import { UnavailableActionDialog } from "@/components/dialogs/unavailable-action-dialog";
import type { UserRow } from "@/lib/schemas/users";
import {
  BatchUsersDeleteDialog,
  BlockedUsersList,
  SingleUserDeleteDialog,
  type BlockedUser,
} from "./delete-dialog";

/** The selected users split into those that can be deleted and those that can't, with why. */
export interface BatchDelete {
  users: UserRow[];
  blocked: BlockedUser[];
}

/**
 * Deleting one user, deleting a selection, and the note shown when none of the selected
 * accounts can be deleted.
 */
export function UsersDeleteDialogs({
  userToDelete,
  onCloseSingle,
  batchDelete,
  onCloseBatch,
  onSuccess,
}: {
  userToDelete: UserRow | null;
  onCloseSingle: () => void;
  batchDelete: BatchDelete | null;
  onCloseBatch: () => void;
  onSuccess: () => void;
}) {
  return (
    <>
      <SingleUserDeleteDialog
        open={Boolean(userToDelete)}
        onOpenChange={(open) => {
          if (!open) onCloseSingle();
        }}
        user={userToDelete}
        onSuccess={onSuccess}
      />

      <BatchUsersDeleteDialog
        open={Boolean(batchDelete && batchDelete.users.length > 0)}
        onOpenChange={(open) => {
          if (!open) onCloseBatch();
        }}
        users={batchDelete?.users ?? []}
        blocked={batchDelete?.blocked ?? []}
        onSuccess={onSuccess}
      />

      <UnavailableActionDialog
        open={Boolean(batchDelete && batchDelete.users.length === 0)}
        onOpenChange={(open) => {
          if (!open) onCloseBatch();
        }}
        icon={Delete02Icon}
        title="Deletion Unavailable"
        description={
          batchDelete?.blocked.length === 1
            ? "The selected account can't be deleted."
            : "None of the selected accounts can be deleted."
        }
      >
        <BlockedUsersList blocked={batchDelete?.blocked ?? []} />
      </UnavailableActionDialog>
    </>
  );
}
