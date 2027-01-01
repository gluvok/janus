import { Edit01Icon } from "@hugeicons/core-free-icons";
import type { GuidebookSection } from "./types";
import { Steps, Term } from "../primitives";

export const plateSection: GuidebookSection = {
  id: "plate",
  title: "Correcting a Plate",
  icon: Edit01Icon,
  content: (
    <Steps>
      <li>
        Only automatic records can be corrected, for when the camera misreads a plate. Manual
        records can’t be edited.
      </li>
      <li>
        Correcting an <Term>entry</Term> changes that entry alone. If it was paired, its weighment
        is marked <Term>Split</Term> and kept as a record, and both entries are matched again by
        their plates.
      </li>
      <li>
        Correcting a <Term>weighment</Term> changes the plate on both of its entries, then matches
        the readings of both plates again. The weighment is kept if its entries still belong
        together, and marked <Term>Split</Term> if they don’t.
      </li>
      <li>
        A reason is required and recorded in Changes. Corrected rows are tinted in the tables.
      </li>
      <li>
        Managers and operators can correct a record once. After that, only an administrator can
        change it again.
      </li>
      <li>A void or split record can’t be corrected.</li>
    </Steps>
  ),
};
