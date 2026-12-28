import type { Metadata } from "next";
import { ChangesView } from "./_components/changes-view";

// BootingScreen renders pages only in the browser, once saved table state has loaded, so the
// server has nothing to validate for instant navigation here.
export const instant = false;

export const metadata: Metadata = {
  title: "Changes",
  description: "Voids, plate corrections, and splits on weighments and entries, with reasons.",
};

export default function ChangesPage() {
  return <ChangesView />;
}
