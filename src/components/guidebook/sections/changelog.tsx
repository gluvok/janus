import { appIcons } from "@/lib/icons";
import type { GuidebookSection } from "./types";
import { Steps, Term } from "../primitives";

export const changelogSection: GuidebookSection = {
  id: "changelog",
  title: "The changelog",
  icon: appIcons.changelog,
  content: (
    <Steps>
      <li>
        Every void and plate correction is recorded with who made it, when, the reason they gave
        and, for a correction, the old and new plate.
      </li>
      <li>
        The <Term>Changelog</Term> page lists them all. Filter by action, entry type, center or
        user.
      </li>
      <li>
        <Term>View Changelog</Term> appears in the actions of an entry or weighment that has been
        changed, and the same history sits at the bottom of its details.
      </li>
    </Steps>
  ),
};
