import { appIcons } from "@/lib/icons";
import type { GuidebookSection } from "./types";
import { Steps, Term } from "../primitives";

export const changesSection: GuidebookSection = {
  id: "changes",
  title: "Changes",
  icon: appIcons.changes,
  content: (
    <Steps>
      <li>
        Every void made by a person and every plate correction is recorded with who made it, when,
        the reason they gave, and—for a correction—the old and new plate.
      </li>
      <li>
        When an entry’s plate is corrected, the readings of both plates are paired again as if it
        had been read right the first time. A weighment that is no longer right is marked split, and
        its other entries get a <Term>Split</Term> change with the same reason.
      </li>
      <li>
        Each change shows the weighment the entry was in before and the one it is in after, for
        example #12 <span aria-hidden="true">→</span>
        <span className="sr-only"> to </span> #15. Both can be opened from the Changes page.
      </li>
      <li>
        The <Term>Changes</Term> page lists them all. Filter by action, entry type, center, or user.
      </li>
      <li>
        <Term>View Changes</Term> appears in the actions of an entry or weighment that has been
        changed, and the same history sits at the bottom of its details.
      </li>
    </Steps>
  ),
};
