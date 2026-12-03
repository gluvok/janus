import { notFound } from "next/navigation";
import type { OperationalMode } from "@/lib/rbac";

/** Props of the `[mode]` pages for entries, weighments and the changelog. */
export interface ModePageProps {
  params: Promise<{ mode: string }>;
}

const MODES: OperationalMode[] = ["automatic", "manual"];

/** Both modes are known ahead of time, so their pages can be prerendered. */
export function generateModeParams(): { mode: OperationalMode }[] {
  return MODES.map((mode) => ({ mode }));
}

/** The mode in the URL; any other segment is a 404. */
export async function resolveMode({ params }: ModePageProps): Promise<OperationalMode> {
  const { mode } = await params;
  const known = MODES.find((candidate) => candidate === mode);
  return known ?? notFound();
}
