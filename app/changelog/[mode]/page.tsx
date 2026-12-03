import type { Metadata } from "next";
import { generateModeParams, resolveMode, type ModePageProps } from "@/lib/mode-route";
import { ChangelogDataTable } from "../_components/data-table";

// BootingScreen renders pages only in the browser, once saved table state has loaded, so the
// server has nothing to validate for instant navigation here.
export const instant = false;

const DESCRIPTIONS = {
  automatic: "Voids and plate corrections on automatic entries and weighments, with reasons.",
  manual: "Voids and plate corrections on manual entries and weighments, with reasons.",
};

export const generateStaticParams = generateModeParams;

export async function generateMetadata(props: ModePageProps): Promise<Metadata> {
  const mode = await resolveMode(props);
  return {
    title: `${mode === "automatic" ? "Automatic" : "Manual"} Changelog`,
    description: DESCRIPTIONS[mode],
  };
}

export default async function ChangelogPage(props: ModePageProps) {
  return <ChangelogDataTable mode={await resolveMode(props)} />;
}
