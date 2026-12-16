import { recordsSection } from "./records";
import { findingSection } from "./finding";
import { manualSection } from "./manual";
import { plateSection } from "./plate";
import { voidSection } from "./void";
import { changelogSection } from "./changelog";
import { slipsSection } from "./slips";
import { rolesSection } from "./roles";
import type { GuidebookSection } from "./types";

export type { GuidebookSection };

/** The guidebook topics, in the order the nav lists them. */
export const SECTIONS: GuidebookSection[] = [
  recordsSection,
  findingSection,
  manualSection,
  plateSection,
  voidSection,
  changelogSection,
  slipsSection,
  rolesSection,
];
