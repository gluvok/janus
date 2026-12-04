import type { Metadata } from "next";
import { WeighmentsView } from "./_components/weighments-view";

// BootingScreen renders pages only in the browser, once saved table state has loaded, so the
// server has nothing to validate for instant navigation here.
export const instant = false;

export const metadata: Metadata = {
  title: "Weighments",
  description: "View and manage automatic and manual weighment cycles and net weight measurements.",
};

export default function WeighmentsPage() {
  return <WeighmentsView />;
}
