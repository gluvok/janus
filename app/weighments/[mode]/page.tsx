import type { Metadata } from "next";
import { generateModeParams, resolveMode, type ModePageProps } from "@/lib/mode-route";
import { WeighmentsDataTable } from "../_components/data-table";

// BootingScreen renders pages only in the browser, once saved table state has loaded, so the
// server has nothing to validate for instant navigation here.
export const instant = false;

const DESCRIPTIONS = {
  automatic: "View and manage automatic weighment cycles and net weight measurements.",
  manual: "View and manage manual weighment cycles and net weight measurements.",
};

export const generateStaticParams = generateModeParams;

export async function generateMetadata(props: ModePageProps): Promise<Metadata> {
  const mode = await resolveMode(props);
  return {
    title: `${mode === "automatic" ? "Automatic" : "Manual"} Weighments`,
    description: DESCRIPTIONS[mode],
  };
}

export default async function WeighmentsPage(props: ModePageProps) {
  return <WeighmentsDataTable mode={await resolveMode(props)} />;
}
