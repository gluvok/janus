import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { CentersDataTable } from "./data-table";

export const metadata: Metadata = {
  title: "Centers | Mesto",
  description: "Manage processing facilities and operational locations.",
};

export default async function CentersPage() {
  const session = await getServerSession();
  if (!session || (session.user.role !== "admin" && session.user.role !== "manager")) {
    redirect("/");
  }

  return <CentersDataTable />;
}
