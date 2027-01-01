"use client";

import dynamic from "next/dynamic";
import { DataTableLayout, type DataTableFilterConfig } from "@/components/data-table";
import { SecurityCheckIcon, UserAdd01Icon } from "@hugeicons/core-free-icons";
import { LazyDialog } from "@/components/app-shell/lazy-dialog";
import { ToolbarActionButton } from "@/components/data-table/toolbar/toolbar-action-button";
import { columns, type UsersTableMeta } from "./columns";
import { ROLE_OPTIONS } from "@/lib/roles";
import { type User, type UserRow } from "@/lib/schemas/users";
import { endpointFetcher } from "@/hooks/data-table/endpoint-fetcher";
import { useDataTable } from "@/hooks/data-table/use-data-table";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import { useUserStore } from "@/stores/use-user-store";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";

const loadCreateUserDialog = () => import("./create-user-dialog");
const CreateUserDialog = dynamic(() => loadCreateUserDialog().then((m) => m.CreateUserDialog));
const EditUserDialog = dynamic(() => import("./edit-user-dialog").then((m) => m.EditUserDialog));
const DeleteUserDialog = dynamic(() =>
  import("./delete-user-dialog").then((m) => m.DeleteUserDialog),
);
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
  const createDialog = useRetainedDialog<true>();
  const editDialog = useRetainedDialog<User>();
  const deleteDialog = useRetainedDialog<User>();
  const accountDialog = useRetainedDialog<true>();
  const canManage = hasRoleAccess(currentUser?.role, RBAC_MATRIX.users.manage);

  const dataTable = useDataTable<UserRow>({
    tableId: "users",
    columns,
    fetchData: endpointFetcher("/api/users"),
    meta: {
      currentUser,
      // Everyone, admins included, edits their own account in the account dialog.
      onEditUser: (user) => {
        if (user.id === currentUser?.id) accountDialog.show(true);
        else editDialog.show(user);
      },
      onDeleteUser: deleteDialog.show,
    } satisfies UsersTableMeta,
  });

  return (
    <DataTableLayout
      instance={dataTable}
      label="Users"
      filterConfigs={FILTER_CONFIGS}
      actions={
        canManage ? (
          <ToolbarActionButton
            icon={UserAdd01Icon}
            label="Add User"
            onPreload={() => void loadCreateUserDialog()}
            onClick={() => createDialog.show(true)}
          />
        ) : undefined
      }
    >
      {canManage ? (
        <LazyDialog dialog={createDialog}>
          {(dialogProps) => <CreateUserDialog {...dialogProps} onSuccess={dataTable.refresh} />}
        </LazyDialog>
      ) : null}

      <LazyDialog dialog={editDialog}>
        {(dialogProps, user) => (
          <EditUserDialog {...dialogProps} user={user} onSuccess={dataTable.refresh} />
        )}
      </LazyDialog>

      <LazyDialog dialog={accountDialog}>
        {(dialogProps) => <AccountDialog {...dialogProps} />}
      </LazyDialog>

      <LazyDialog dialog={deleteDialog}>
        {(dialogProps, user) => (
          <DeleteUserDialog {...dialogProps} user={user} onSuccess={dataTable.refresh} />
        )}
      </LazyDialog>
    </DataTableLayout>
  );
}
