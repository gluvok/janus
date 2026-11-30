import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";
import { UsersDataTable } from "./data-table";

export const metadata: Metadata = {
  title: "Users | Mesto",
  description: "Configure system operators, roles, and access credentials.",
};

export default async function UsersPage() {
  const session = await getServerSession();
  if (!session || !hasRoleAccess(session.user.role, RBAC_MATRIX.users.view)) {
    redirect("/");
  }

  return <UsersDataTable />;
}
