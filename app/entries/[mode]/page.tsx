import type { Metadata } from "next";
import { generateModeParams, resolveMode, type ModePageProps } from "@/lib/mode-route";
import { EntriesDataTable } from "../_components/data-table";

// BootingScreen renders pages only in the browser, once saved table state has loaded, so the
// server has nothing to validate for instant navigation here.
export const instant = false;

const DESCRIPTIONS = {
  automatic: "View and manage automatic raw scale readings and vehicle plate entries.",
  manual: "View and manage manually recorded scale readings and vehicle plate entries.",
};

export const generateStaticParams = generateModeParams;

export async function generateMetadata(props: ModePageProps): Promise<Metadata> {
  const mode = await resolveMode(props);
  return {
    title: `${mode === "automatic" ? "Automatic" : "Manual"} Entries`,
    description: DESCRIPTIONS[mode],
  };
}

export default async function EntriesPage(props: ModePageProps) {
  return <EntriesDataTable mode={await resolveMode(props)} />;
}
