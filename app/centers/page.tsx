import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { hasRoleAccess, RBAC_MATRIX } from "@/lib/rbac";
import { CentersDataTable } from "./data-table";

export const metadata: Metadata = {
  title: "Centers | Mesto",
  description: "Manage processing facilities and operational locations.",
};

export default async function CentersPage() {
  const session = await getServerSession();
  if (!session || !hasRoleAccess(session.user.role, RBAC_MATRIX.centers.view)) {
    redirect("/");
  }

  return <CentersDataTable />;
}
