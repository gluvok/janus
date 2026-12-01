import type { Metadata } from "next";
import { ChangelogDataTable } from "../data-table";

export const metadata: Metadata = {
  title: "Automatic Changelog | Mesto",
  description: "Voids and plate corrections on automatic entries and weighments, with reasons.",
};

export default function AutomaticChangelogPage() {
  return <ChangelogDataTable mode="automatic" />;
}
