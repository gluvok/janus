"use client";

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
import type { DeleteTarget } from "./delete-users-dialog";
import { ROLE_OPTIONS } from "@/lib/roles";
import { type User, type UserRow } from "@/lib/schemas/users";
import { useLazyDialog } from "@/hooks/use-lazy-dialog";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import { useUserStore } from "@/stores/use-user-store";
import { getUserDeleteBlockedReason, hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";

const loadCreateUserDialog = () => import("./create-user-dialog");
const CreateUserDialog = dynamic(() => loadCreateUserDialog().then((m) => m.CreateUserDialog));
const EditUserDialog = dynamic(() => import("./edit-user-dialog").then((m) => m.EditUserDialog));
const DeleteUsersDialog = dynamic(() =>
  import("./delete-users-dialog").then((m) => m.DeleteUsersDialog),
);
const AccountDialog = dynamic(() =>
  import("@/components/layout/dialogs/account/account-dialog").then((m) => m.AccountDialog),
);

const USER_COLUMNS = {
  manage: getColumns({ canManage: true }),
  view: getColumns({ canManage: false }),
};

const FILTER_CONFIGS: DataTableFilterConfig[] = [
  {
    key: "role",
    title: "Role",
    options: ROLE_OPTIONS,
    categoryIcon: SecurityCheckIcon,
  },
];

function buildDeleteSelection(currentUser: User | null, selectedRows: UserRow[]): DeleteTarget {
  const users: UserRow[] = [];
  const blocked: BlockedUser[] = [];
  for (const user of selectedRows) {
    const reason = getUserDeleteBlockedReason(currentUser, user);
    if (reason) blocked.push({ user, reason });
    else users.push(user);
  }
  return { kind: "selection", users, blocked };
}

export function UsersDataTable() {
  const currentUser = useUserStore((s) => s.user);
  const createDialog = useLazyDialog();
  const editDialog = useRetainedDialog<User>();
  const deleteDialog = useRetainedDialog<DeleteTarget>();
  const accountDialog = useLazyDialog();
  const canManage = hasRoleAccess(currentUser?.role, RBAC_MATRIX.users.manage);

  const dataTable = useDataTable<UserRow>({
    tableId: "users",
    columns: canManage ? USER_COLUMNS.manage : USER_COLUMNS.view,
    fetchData: endpointFetcher("/api/users"),
    meta: {
      currentUser,
      // Everyone, admins included, edits their own account in the account dialog.
      onEditUser: (user) => {
        if (user.id === currentUser?.id) accountDialog.setOpen(true);
        else editDialog.show(user);
      },
      onDeleteUser: (user) => deleteDialog.show({ kind: "single", user }),
    } satisfies UsersTableMeta,
  });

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
            onPreload={() => void loadCreateUserDialog()}
            onClick={() => createDialog.setOpen(true)}
          />
        ) : undefined
      }
      bulkActions={
        canManage ? (
          <BulkDeleteBar
            selectedCount={dataTable.selectedRows.length}
            onClearSelection={() => dataTable.setRowSelection({})}
            onDelete={() =>
              deleteDialog.show(buildDeleteSelection(currentUser, dataTable.selectedRows))
            }
          />
        ) : undefined
      }
    >
      {canManage && createDialog.mounted ? (
        <DialogBoundary open={createDialog.open} onOpenChange={createDialog.setOpen}>
          <CreateUserDialog
            open={createDialog.open}
            onOpenChange={createDialog.setOpen}
            onSuccess={handleMutationSuccess}
          />
        </DialogBoundary>
      ) : null}

      {editDialog.value ? (
        <DialogBoundary open={editDialog.open} onOpenChange={editDialog.setOpen}>
          <EditUserDialog
            open={editDialog.open}
            onOpenChange={editDialog.setOpen}
            user={editDialog.value}
            onSuccess={handleMutationSuccess}
          />
        </DialogBoundary>
      ) : null}

      {accountDialog.mounted ? (
        <DialogBoundary open={accountDialog.open} onOpenChange={accountDialog.setOpen}>
          <AccountDialog
            open={accountDialog.open}
            onOpenChange={accountDialog.setOpen}
            onSaved={dataTable.refresh}
          />
        </DialogBoundary>
      ) : null}

      {deleteDialog.value ? (
        <DialogBoundary open={deleteDialog.open} onOpenChange={deleteDialog.setOpen}>
          <DeleteUsersDialog
            open={deleteDialog.open}
            onOpenChange={deleteDialog.setOpen}
            target={deleteDialog.value}
            onSuccess={handleMutationSuccess}
          />
        </DialogBoundary>
      ) : null}
    </DataTableLayout>
  );
}
