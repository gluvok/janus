"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DataTableLayout,
  type DataTableFilterConfig,
  useDataTable,
  endpointFetcher,
} from "@/components/data-table";
import { SecurityCheckIcon, UserAdd01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { getColumns, type UsersTableMeta } from "./columns";
import { CreateUserDialog, EditUserDialog } from "./staff-user-dialog";
import { BulkDeleteBar } from "./bulk-delete-bar";
import type { BlockedUser } from "./delete-dialog";
import { UsersDeleteDialogs, type BatchDelete } from "./users-delete-dialogs";
import { ROLE_OPTIONS } from "@/lib/roles";
import { type User, type UserRow } from "@/lib/schemas/users";
import { useUserStore } from "@/stores/use-user-store";
import { getUserDeleteBlockedReason, hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";
import { AccountDialog } from "@/components/layout/dialogs/account/account-dialog";

const FILTER_CONFIGS: DataTableFilterConfig[] = [
  {
    key: "role",
    title: "Role",
    options: [{ value: "all", label: "All Roles" }, ...ROLE_OPTIONS],
    categoryIcon: SecurityCheckIcon,
  },
];

export function UsersDataTable() {
  const currentUser = useUserStore((s) => s.user);
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [userToEdit, setUserToEdit] = useState<User | null>(null);
  const [userToDelete, setUserToDelete] = useState<UserRow | null>(null);
  const [batchDelete, setBatchDelete] = useState<BatchDelete | null>(null);

  const [accountOpen, setAccountOpen] = useState(false);
  const canManage = hasRoleAccess(currentUser?.role, RBAC_MATRIX.users.manage);

  const dataTable = useDataTable<UserRow>({
    tableId: "users",
    columns: getColumns({ canManage }),
    fetchData: endpointFetcher("/api/users"),
    meta: {
      currentUser,
      // Everyone, admins included, edits their own account in the account dialog.
      onEditUser: (user) => {
        if (user.id === currentUser?.id) setAccountOpen(true);
        else setUserToEdit(user);
      },
      onDeleteUser: setUserToDelete,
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
    setBatchDelete({ users, blocked });
  };

  const handleMutationSuccess = () => {
    dataTable.setRowSelection({});
    dataTable.refresh();
  };

  return (
    <DataTableLayout
      instance={dataTable}
      searchPlaceholder="Search users..."
      filterConfigs={FILTER_CONFIGS}
      actions={
        canManage ? (
          <Button
            size="sm"
            onClick={() => setCreateUserOpen(true)}
            className="h-7 gap-1 px-2 text-2xs"
          >
            <HugeiconsIcon icon={UserAdd01Icon} data-icon="inline-start" />
            <span>Add User</span>
          </Button>
        ) : undefined
      }
      bulkActions={
        canManage && (
          <BulkDeleteBar
            selectedCount={dataTable.selectedCount}
            onClearSelection={() => dataTable.setRowSelection({})}
            onDelete={openBatchDelete}
          />
        )
      }
    >
      <CreateUserDialog
        open={createUserOpen}
        onOpenChange={setCreateUserOpen}
        onSuccess={handleMutationSuccess}
      />

      {userToEdit && (
        <EditUserDialog
          open={Boolean(userToEdit)}
          onOpenChange={(open) => {
            if (!open) setUserToEdit(null);
          }}
          user={userToEdit}
          onSuccess={handleMutationSuccess}
        />
      )}

      {currentUser && (
        <AccountDialog
          open={accountOpen}
          onOpenChange={setAccountOpen}
          user={currentUser}
          onSaved={dataTable.refresh}
        />
      )}

      <UsersDeleteDialogs
        userToDelete={userToDelete}
        onCloseSingle={() => setUserToDelete(null)}
        batchDelete={batchDelete}
        onCloseBatch={() => setBatchDelete(null)}
        onSuccess={handleMutationSuccess}
      />
    </DataTableLayout>
  );
}
