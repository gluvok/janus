import type { Metadata } from "next";
import { ChangelogDataTable } from "../data-table";

export const metadata: Metadata = {
  title: "Manual Changelog | Mesto",
  description: "Voids and plate corrections on manual entries and weighments, with reasons.",
};

export default function ManualChangelogPage() {
  return <ChangelogDataTable mode="manual" />;
}
