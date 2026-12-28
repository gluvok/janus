import { weighmentsSection } from "./weighments";
import { entriesSection } from "./entries";
import { findingSection } from "./finding";
import { manualSection } from "./manual";
import { plateSection } from "./plate";
import { voidSection } from "./void";
import { changesSection } from "./changes";
import { slipsSection } from "./slips";
import { rolesSection } from "./roles";
import type { GuidebookSection } from "./types";

export type { GuidebookSection };

/** The guidebook topics, in the order the nav lists them. */
export const SECTIONS: GuidebookSection[] = [
  weighmentsSection,
  entriesSection,
  findingSection,
  manualSection,
  plateSection,
  voidSection,
  changesSection,
  slipsSection,
  rolesSection,
];
