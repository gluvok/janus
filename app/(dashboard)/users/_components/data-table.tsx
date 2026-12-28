"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  DataTableLayout,
  type DataTableFilterConfig,
  useDataTable,
  endpointFetcher,
} from "@/components/data-table";
import { SecurityCheckIcon, UserAdd01Icon } from "@hugeicons/core-free-icons";
import { DialogBoundary } from "@/components/app-shell/dialog-boundary";
import { ToolbarActionButton } from "@/components/data-table/toolbar/toolbar-action-button";
import { getColumns, type UsersTableMeta } from "./columns";
import { BulkDeleteBar } from "./bulk-delete-bar";
import type { BlockedUser } from "./blocked-users-list";
import { DeleteUsersDialog, type DeleteTarget } from "./delete-users-dialog";
import { ROLE_OPTIONS } from "@/lib/roles";
import { type User, type UserRow } from "@/lib/schemas/users";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import { useUserStore } from "@/stores/use-user-store";
import { getUserDeleteBlockedReason, hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";

const CreateUserDialog = dynamic(() =>
  import("./create-user-dialog").then((m) => m.CreateUserDialog),
);
const EditUserDialog = dynamic(() => import("./edit-user-dialog").then((m) => m.EditUserDialog));
const AccountDialog = dynamic(() =>
  import("@/components/layout/dialogs/account/account-dialog").then((m) => m.AccountDialog),
);

const FILTER_CONFIGS: DataTableFilterConfig[] = [
  {
    key: "role",
    title: "Role",
    options: ROLE_OPTIONS,
    categoryIcon: SecurityCheckIcon,
  },
];

export function UsersDataTable() {
  const currentUser = useUserStore((s) => s.user);
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [hasOpenedCreate, setHasOpenedCreate] = useState(false);
  const editDialog = useRetainedDialog<User>();
  const deleteDialog = useRetainedDialog<DeleteTarget>();

  const [accountOpen, setAccountOpen] = useState(false);
  const [hasOpenedAccount, setHasOpenedAccount] = useState(false);
  const canManage = hasRoleAccess(currentUser?.role, RBAC_MATRIX.users.manage);

  const dataTable = useDataTable<UserRow>({
    tableId: "users",
    columns: getColumns({ canManage }),
    fetchData: endpointFetcher("/api/users"),
    meta: {
      currentUser,
      // Everyone, admins included, edits their own account in the account dialog.
      onEditUser: (user) => {
        if (user.id === currentUser?.id) {
          setHasOpenedAccount(true);
          setAccountOpen(true);
        } else editDialog.show(user);
      },
      onDeleteUser: (user) => deleteDialog.show({ kind: "single", user }),
    } satisfies UsersTableMeta,
  });

  const openBatchDelete = () => {
    const users: UserRow[] = [];
    const blocked: BlockedUser[] = [];
    for (const user of dataTable.selectedRows) {
      const reason = getUserDeleteBlockedReason(currentUser, user);
      if (reason) blocked.push({ user, reason });
      else users.push(user);
    }
    deleteDialog.show({ kind: "selection", users, blocked });
  };

  const handleMutationSuccess = () => {
    dataTable.setRowSelection({});
    dataTable.refresh();
  };

  return (
    <DataTableLayout
      instance={dataTable}
      filterConfigs={FILTER_CONFIGS}
      actions={
        canManage ? (
          <ToolbarActionButton
            icon={UserAdd01Icon}
            label="Add User"
            onClick={() => {
              setHasOpenedCreate(true);
              setCreateUserOpen(true);
            }}
          />
        ) : undefined
      }
      bulkActions={
        canManage && (
          <BulkDeleteBar
            selectedCount={dataTable.selectedRows.length}
            onClearSelection={() => dataTable.setRowSelection({})}
            onDelete={openBatchDelete}
          />
        )
      }
    >
      {canManage && (hasOpenedCreate || createUserOpen) && (
        <DialogBoundary open={createUserOpen} onOpenChange={setCreateUserOpen}>
          <CreateUserDialog
            open={createUserOpen}
            onOpenChange={setCreateUserOpen}
            onSuccess={handleMutationSuccess}
          />
        </DialogBoundary>
      )}

      {editDialog.value && (
        <DialogBoundary open={editDialog.open} onOpenChange={editDialog.setOpen}>
          <EditUserDialog
            open={editDialog.open}
            onOpenChange={editDialog.setOpen}
            user={editDialog.value}
            onSuccess={handleMutationSuccess}
          />
        </DialogBoundary>
      )}

      {(hasOpenedAccount || accountOpen) && (
        <DialogBoundary open={accountOpen} onOpenChange={setAccountOpen}>
          <AccountDialog
            open={accountOpen}
            onOpenChange={setAccountOpen}
            onSaved={dataTable.refresh}
          />
        </DialogBoundary>
      )}

      {deleteDialog.value && (
        <DeleteUsersDialog
          open={deleteDialog.open}
          onOpenChange={deleteDialog.setOpen}
          target={deleteDialog.value}
          onSuccess={handleMutationSuccess}
        />
      )}
    </DataTableLayout>
  );
}
