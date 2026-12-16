import { Edit01Icon } from "@hugeicons/core-free-icons";
import type { GuidebookSection } from "./types";
import { Steps, Term } from "../primitives";

export const plateSection: GuidebookSection = {
  id: "plate",
  title: "Correcting a plate",
  icon: Edit01Icon,
  content: (
    <Steps>
      <li>
        Only automatic records can be corrected, for when the camera misreads a plate. Manual
        records cannot.
      </li>
      <li>
        Correcting an <Term>entry</Term> changes that entry alone. If it was paired, its weighment
        is marked <Term>Split</Term> and kept as a record, and both entries are matched again by
        their plates. If the two readings that are matched again have equal weights, the new
        weighment is void and so are both entries.
      </li>
      <li>
        Correcting a <Term>weighment</Term> changes the plate on both of its entries.
      </li>
      <li>
        A reason is required and is recorded in Changes. A record counts as corrected once Changes
        holds a plate correction for it or for its weighment. Corrected rows are tinted in the
        tables.
      </li>
      <li>
        Managers and operators can correct a record once. After that, only an admin can change it
        again.
      </li>
      <li>A void or split record can&apos;t be corrected.</li>
    </Steps>
  ),
};
