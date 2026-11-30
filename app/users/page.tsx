import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { UsersDataTable } from "./data-table";

export const metadata: Metadata = {
  title: "Users | Mesto",
  description: "Configure system operators, roles, and access credentials.",
};

export default async function UsersPage() {
  const session = await getServerSession();
  if (!session || session.user.role !== "admin") {
    redirect("/");
  }

  return <UsersDataTable />;
}
